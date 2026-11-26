DROP POLICY IF EXISTS "director read followups" ON public.debt_followups;
DROP POLICY IF EXISTS "director read config" ON public.app_config;
DROP POLICY IF EXISTS "director read settings" ON public.system_settings;
DROP POLICY IF EXISTS "director read prices" ON public.price_catalog;
DROP POLICY IF EXISTS "director read expenses" ON public.expenses_and_stock;

CREATE OR REPLACE FUNCTION public.expense_summary(p_start date, p_end date)
RETURNS TABLE(entry_type text, category text, department text, entries bigint, amount_in numeric, amount_out numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.has_any_role(auth.uid(), ARRAY['admin','finance','staff','director']::public.app_role[]) THEN RAISE EXCEPTION 'Access denied'; END IF;
 RETURN QUERY SELECT e.entry_type, coalesce(e.category,''), coalesce(e.department,''), count(*), coalesce(sum(e.amount_in),0), coalesce(sum(e.amount_out),0)
 FROM public.expenses_and_stock e WHERE e.entry_date BETWEEN p_start AND p_end GROUP BY 1,2,3;
END $$;
REVOKE ALL ON FUNCTION public.expense_summary(date,date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.expense_summary(date,date) TO authenticated;
CREATE FUNCTION public.report_targets(p_month date)
RETURNS TABLE(monthly_sales_target numeric, monthly_expense_budget numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.has_any_role(auth.uid(), ARRAY['admin','finance','director']::public.app_role[]) THEN RAISE EXCEPTION 'Access denied'; END IF;
 RETURN QUERY SELECT coalesce(s.monthly_sales_target, c.default_sales_target), coalesce(s.monthly_expense_budget,c.default_expense_budget)
 FROM public.app_config c LEFT JOIN public.system_settings s ON s.reporting_month=p_month WHERE c.id=1;
END $$;
REVOKE ALL ON FUNCTION public.report_targets(date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.report_targets(date) TO authenticated;

CREATE TABLE public.sale_invoices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), invoice_no text NOT NULL UNIQUE,
 department text NOT NULL, created_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.sale_invoices TO authenticated;
GRANT ALL ON public.sale_invoices TO service_role;
ALTER TABLE public.sale_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "roles read invoice headers" ON public.sale_invoices FOR SELECT TO authenticated USING(public.has_any_role(auth.uid(), ARRAY['admin','finance','staff','director']::public.app_role[]));
ALTER TABLE public.sales_transactions ADD COLUMN invoice_id uuid REFERENCES public.sale_invoices(id);
ALTER TABLE public.sales_transactions ADD COLUMN credit_allocated numeric;
ALTER TABLE public.sales_transactions ADD COLUMN recorded_by_user_id uuid;
COMMENT ON COLUMN public.sales_transactions.credit_allocated IS 'Explicit new-sale credit allocation; remains unpaid in debt views. NULL marks legacy workbook rows.';
UPDATE public.sales_transactions SET recorded_by_user_id=created_by;

CREATE OR REPLACE FUNCTION public.sale_audit_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE expected numeric; comp boolean; header public.sale_invoices;
BEGIN
 IF TG_OP='INSERT' THEN
  NEW.created_by:=coalesce(auth.uid(),NEW.created_by); NEW.recorded_by_user_id:=NEW.created_by; NEW.created_at:=now();
  IF auth.uid() IS NOT NULL THEN SELECT coalesce(nullif(full_name,''),email) INTO NEW.recorded_by_name FROM public.profiles WHERE id=auth.uid(); END IF;
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') AND NEW.invoice_id IS NULL THEN RAISE EXCEPTION 'Save sales through a numbered invoice'; END IF;
 ELSE
  NEW.created_by:=OLD.created_by; NEW.recorded_by_user_id:=OLD.recorded_by_user_id; NEW.created_at:=OLD.created_at; NEW.recorded_by_name:=OLD.recorded_by_name;
  IF NEW.invoice_id IS DISTINCT FROM OLD.invoice_id THEN RAISE EXCEPTION 'Invoice ownership cannot change'; END IF;
  IF NEW.invoice_no IS DISTINCT FROM OLD.invoice_no THEN
   IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only an admin can change an invoice number'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended(coalesce(NEW.invoice_no,''),0));
   IF EXISTS(SELECT 1 FROM public.sales_transactions s WHERE s.invoice_no=NEW.invoice_no AND s.id<>NEW.id AND (NEW.invoice_id IS NULL OR s.invoice_id IS DISTINCT FROM NEW.invoice_id)) THEN RAISE EXCEPTION 'Duplicate invoice number'; END IF;
  END IF;
 END IF;
 IF NEW.invoice_id IS NOT NULL THEN
  SELECT * INTO header FROM public.sale_invoices WHERE id=NEW.invoice_id;
  IF NOT FOUND OR header.invoice_no IS DISTINCT FROM NEW.invoice_no OR header.department IS DISTINCT FROM NEW.department THEN RAISE EXCEPTION 'Invoice header mismatch'; END IF;
  IF TG_OP='INSERT' AND header.created_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Invoice owner mismatch'; END IF;
 END IF;
 IF NEW.credit_allocated IS NOT NULL THEN
  expected:=greatest(0,round(NEW.qty*NEW.unit_price-NEW.discount,2));
  comp:=upper(NEW.customer_name_upper) ~ '(MANAGEMENT|COMPLIMENTARY|VOLUNTEER)';
  IF NEW.qty<=0 OR NEW.unit_price<0 OR NEW.discount<0 OR least(NEW.paid_cash,NEW.paid_airtel,NEW.paid_bank,NEW.paid_dr_credit,NEW.credit_allocated)<0 THEN RAISE EXCEPTION 'Amounts must be nonnegative and quantity positive'; END IF;
  IF NEW.total_net<>expected THEN RAISE EXCEPTION 'Line total does not match quantity, price and discount'; END IF;
  IF NOT(comp AND NEW.paid_cash+NEW.paid_airtel+NEW.paid_bank+NEW.paid_dr_credit+NEW.credit_allocated=0)
   AND NEW.total_net<>NEW.paid_cash+NEW.paid_airtel+NEW.paid_bank+NEW.paid_dr_credit+NEW.credit_allocated THEN RAISE EXCEPTION 'Payment and credit must equal line total'; END IF;
  IF NEW.credit_allocated>0 AND NOT EXISTS(SELECT 1 FROM public.customers c WHERE c.match_key=public.name_key(NEW.customer_name_upper) AND c.match_key<>'') THEN RAISE EXCEPTION 'Credit needs an existing customer'; END IF;
  IF TG_OP='INSERT' AND NEW.paid_dr_credit<>0 THEN RAISE EXCEPTION 'New credit is unpaid debt, not a workbook Dr settlement'; END IF;
  IF TG_OP='UPDATE' AND NEW.paid_dr_credit IS DISTINCT FROM OLD.paid_dr_credit THEN RAISE EXCEPTION 'Original workbook Dr settlement cannot change'; END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.save_sale_invoice(p_rows jsonb, p_edit_id uuid DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.sales_transactions; oldrow public.sales_transactions; rowjson jsonb; no text; dep text; inv uuid; n integer;
BEGIN
 IF NOT public.has_any_role(auth.uid(), ARRAY['admin','staff']::public.app_role[]) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active) THEN RAISE EXCEPTION 'Not allowed to record sales'; END IF;
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invoice items required'; END IF;
 n:=jsonb_array_length(p_rows);
 IF n<1 OR n>100 THEN RAISE EXCEPTION 'Invoice needs 1 to 100 items'; END IF;
 dep:=p_rows->0->>'department'; no:=nullif(btrim(p_rows->0->>'invoice_no'),'');
 IF NOT EXISTS(SELECT 1 FROM public.invoice_counters WHERE department=dep) THEN RAISE EXCEPTION 'Unknown department'; END IF;
 IF p_edit_id IS NOT NULL THEN
  IF n<>1 THEN RAISE EXCEPTION 'Edit one sale line at a time'; END IF;
  SELECT * INTO oldrow FROM public.sales_transactions WHERE id=p_edit_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sale not found'; END IF;
  IF dep<>oldrow.department THEN RAISE EXCEPTION 'Cannot move sale between departments'; END IF;
  inv:=oldrow.invoice_id;
  IF no IS DISTINCT FROM oldrow.invoice_no AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only an admin can change invoice numbers'; END IF;
 ELSE
  IF no IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Staff invoice numbers are automatic'; END IF;
  IF no IS NULL THEN no:=public.next_invoice_no(dep); END IF;
 END IF;
 IF no IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(no,0));
  IF (p_edit_id IS NULL OR no IS DISTINCT FROM oldrow.invoice_no) AND (EXISTS(SELECT 1 FROM public.sales_transactions WHERE invoice_no=no) OR EXISTS(SELECT 1 FROM public.sale_invoices WHERE invoice_no=no AND id IS DISTINCT FROM inv)) THEN RAISE EXCEPTION 'Duplicate invoice number: %',no; END IF;
 END IF;
 IF p_edit_id IS NULL THEN
  INSERT INTO public.sale_invoices(invoice_no,department) VALUES(no,dep) RETURNING id INTO inv;
 ELSIF inv IS NOT NULL AND no IS DISTINCT FROM oldrow.invoice_no THEN
  IF no IS NULL THEN RAISE EXCEPTION 'Invoice number required'; END IF;
  UPDATE public.sale_invoices SET invoice_no=no WHERE id=inv;
  UPDATE public.sales_transactions SET invoice_no=no WHERE invoice_id=inv;
 END IF;
 FOR rowjson IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  r:=jsonb_populate_record(NULL::public.sales_transactions,rowjson);
  IF r.department IS DISTINCT FROM dep OR r.credit_allocated IS NULL OR r.qty IS NULL OR r.unit_price IS NULL OR r.discount IS NULL OR r.total_net IS NULL OR r.paid_cash IS NULL OR r.paid_airtel IS NULL OR r.paid_bank IS NULL OR r.paid_dr_credit IS NULL OR r.tx_date IS NULL OR nullif(btrim(r.item_name),'') IS NULL THEN RAISE EXCEPTION 'Every item needs complete sale amounts and date'; END IF;
  IF p_edit_id IS NULL THEN
   INSERT INTO public.sales_transactions(tx_date,invoice_no,invoice_id,department,customer_name_upper,item_name,qty,hours,court_type,day_type,time_slot,unit_price,discount,net_amount,total_net,paid_cash,paid_airtel,paid_bank,paid_dr_credit,credit_allocated,notes)
   VALUES(r.tx_date,no,inv,dep,coalesce(r.customer_name_upper,''),r.item_name,r.qty,r.hours,r.court_type,r.day_type,r.time_slot,r.unit_price,r.discount,r.unit_price,r.total_net,r.paid_cash,r.paid_airtel,r.paid_bank,r.paid_dr_credit,r.credit_allocated,r.notes);
  ELSE
   UPDATE public.sales_transactions SET tx_date=r.tx_date,invoice_no=no,customer_name_upper=coalesce(r.customer_name_upper,''),item_name=r.item_name,qty=r.qty,hours=r.hours,court_type=r.court_type,day_type=r.day_type,time_slot=r.time_slot,unit_price=r.unit_price,discount=r.discount,net_amount=r.unit_price,total_net=r.total_net,paid_cash=r.paid_cash,paid_airtel=r.paid_airtel,paid_bank=r.paid_bank,paid_dr_credit=r.paid_dr_credit,credit_allocated=r.credit_allocated,notes=r.notes WHERE id=p_edit_id;
  END IF;
 END LOOP;
 RETURN coalesce(no,'');
END $$;
REVOKE ALL ON FUNCTION public.save_sale_invoice(jsonb,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.save_sale_invoice(jsonb,uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.next_invoice_no(text) FROM authenticated;
