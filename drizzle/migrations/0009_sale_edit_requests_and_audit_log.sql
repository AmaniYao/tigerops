CREATE TABLE public.sale_edit_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales_transactions(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL,
  requested_by_name text NOT NULL DEFAULT '',
  reason text NOT NULL,
  previous_values jsonb NOT NULL,
  proposed_values jsonb NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  admin_note text,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT ON public.sale_edit_requests TO authenticated;
GRANT ALL ON public.sale_edit_requests TO service_role;
ALTER TABLE public.sale_edit_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read own sale edit requests"
ON public.sale_edit_requests FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'staff') AND requested_by = auth.uid());
CREATE POLICY "admin read all sale edit requests"
ON public.sale_edit_requests FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE UNIQUE INDEX sale_edit_requests_one_pending_per_sale_idx
ON public.sale_edit_requests(sale_id) WHERE status = 'PENDING';
CREATE INDEX sale_edit_requests_requester_created_idx
ON public.sale_edit_requests(requested_by, created_at DESC);
CREATE INDEX sale_edit_requests_status_created_idx
ON public.sale_edit_requests(status, created_at DESC);

CREATE TABLE public.audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  actor_id uuid,
  actor_name text NOT NULL DEFAULT '',
  action text NOT NULL,
  previous_values jsonb,
  new_values jsonb,
  approval_status text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT ON public.audit_log TO authenticated;
GRANT ALL ON public.audit_log TO service_role;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read audit log"
ON public.audit_log FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX audit_log_entity_created_idx
ON public.audit_log(entity_type, entity_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.submit_sale_edit_request(
  p_sale_id uuid,
  p_values jsonb,
  p_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  s public.sales_transactions;
  request_id uuid;
  requester_name text;
  proposed jsonb;
  proposed_invoice text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'staff')
     OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active) THEN
    RAISE EXCEPTION 'Only active staff can request sale edits';
  END IF;
  IF jsonb_typeof(p_values) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Proposed sale values are required';
  END IF;
  IF nullif(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'Give a reason for the edit request';
  END IF;

  SELECT * INTO s FROM public.sales_transactions
  WHERE id = p_sale_id
    AND recorded_by_user_id = auth.uid()
    AND created_at >= now() - interval '24 hours'
    AND created_at <= now();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'You can request edits only for sales you recorded in the last 24 hours';
  END IF;

  proposed_invoice := nullif(upper(btrim(p_values->>'invoice_no')), '');
  IF s.department = 'FOOD' AND proposed_invoice IS NULL THEN
    RAISE EXCEPTION 'Inv / CS # is required for Food';
  END IF;
  IF s.department <> 'FOOD' AND proposed_invoice IS DISTINCT FROM s.invoice_no THEN
    RAISE EXCEPTION 'Invoice numbers outside Food cannot be changed by request';
  END IF;
  IF nullif(btrim(p_values->>'item_name'), '') IS NULL
     OR p_values->>'tx_date' IS NULL
     OR p_values->>'qty' IS NULL
     OR p_values->>'unit_price' IS NULL
     OR p_values->>'discount' IS NULL
     OR p_values->>'total_net' IS NULL
     OR p_values->>'paid_cash' IS NULL
     OR p_values->>'paid_airtel' IS NULL
     OR p_values->>'paid_bank' IS NULL
     OR p_values->>'credit_allocated' IS NULL THEN
    RAISE EXCEPTION 'Complete every editable sale field before requesting the edit';
  END IF;

  proposed := jsonb_build_object(
    'tx_date', p_values->'tx_date',
    'invoice_no', to_jsonb(CASE WHEN s.department = 'FOOD' THEN proposed_invoice ELSE s.invoice_no END),
    'department', to_jsonb(s.department),
    'customer_name_upper', p_values->'customer_name_upper',
    'item_name', p_values->'item_name',
    'qty', p_values->'qty',
    'hours', p_values->'hours',
    'court_type', p_values->'court_type',
    'day_type', p_values->'day_type',
    'time_slot', p_values->'time_slot',
    'unit_price', p_values->'unit_price',
    'discount', p_values->'discount',
    'net_amount', p_values->'net_amount',
    'total_net', p_values->'total_net',
    'paid_cash', p_values->'paid_cash',
    'paid_airtel', p_values->'paid_airtel',
    'paid_bank', p_values->'paid_bank',
    'paid_dr_credit', to_jsonb(s.paid_dr_credit),
    'credit_allocated', p_values->'credit_allocated',
    'notes', p_values->'notes'
  );

  SELECT coalesce(nullif(full_name, ''), email, auth.uid()::text)
  INTO requester_name FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.sale_edit_requests(
    sale_id, requested_by, requested_by_name, reason,
    previous_values, proposed_values
  ) VALUES (
    s.id, auth.uid(), coalesce(requester_name, ''), btrim(p_reason), to_jsonb(s), proposed
  ) RETURNING id INTO request_id;

  INSERT INTO public.audit_log(
    entity_type, entity_id, actor_id, actor_name, action,
    previous_values, new_values, approval_status
  ) VALUES (
    'SALE_EDIT_REQUEST', request_id, auth.uid(), coalesce(requester_name, ''), 'REQUESTED',
    to_jsonb(s), proposed, 'PENDING'
  );
  RETURN request_id;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'This sale already has a pending edit request';
END;
$function$;

CREATE OR REPLACE FUNCTION public.review_sale_edit_request(
  p_request_id uuid,
  p_action text,
  p_note text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  req public.sale_edit_requests;
  before_sale public.sales_transactions;
  after_sale public.sales_transactions;
  decision text := upper(p_action);
  reviewer_name text;
  saved_invoice text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin')
     OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active) THEN
    RAISE EXCEPTION 'Only an active admin can review sale edit requests';
  END IF;
  IF decision NOT IN ('APPROVED', 'REJECTED') THEN
    RAISE EXCEPTION 'Choose Approve or Reject';
  END IF;

  SELECT * INTO req FROM public.sale_edit_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Edit request not found'; END IF;
  IF req.status <> 'PENDING' THEN RAISE EXCEPTION 'This edit request has already been reviewed'; END IF;

  SELECT coalesce(nullif(full_name, ''), email, auth.uid()::text)
  INTO reviewer_name FROM public.profiles WHERE id = auth.uid();

  IF decision = 'APPROVED' THEN
    SELECT * INTO before_sale FROM public.sales_transactions WHERE id = req.sale_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The sale no longer exists'; END IF;
    saved_invoice := public.save_sale_invoice(jsonb_build_array(req.proposed_values), req.sale_id);
    SELECT * INTO after_sale FROM public.sales_transactions WHERE id = req.sale_id;
  END IF;

  UPDATE public.sale_edit_requests
  SET status = decision,
      admin_note = nullif(btrim(p_note), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  WHERE id = req.id;

  INSERT INTO public.audit_log(
    entity_type, entity_id, actor_id, actor_name, action,
    previous_values, new_values, approval_status
  ) VALUES (
    'SALE_EDIT_REQUEST', req.id, auth.uid(), coalesce(reviewer_name, ''), decision,
    CASE WHEN decision = 'APPROVED' THEN to_jsonb(before_sale) ELSE req.previous_values END,
    CASE WHEN decision = 'APPROVED' THEN to_jsonb(after_sale) ELSE req.proposed_values END,
    decision
  );
  RETURN coalesce(saved_invoice, req.id::text);
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_sale_edit_request(uuid, jsonb, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_sale_edit_request(uuid, jsonb, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.review_sale_edit_request(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.review_sale_edit_request(uuid, text, text) TO authenticated, service_role;
