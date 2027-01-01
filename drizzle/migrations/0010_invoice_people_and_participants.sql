ALTER TABLE public.sale_invoices ADD COLUMN party_size integer NOT NULL DEFAULT 1 CONSTRAINT sale_invoices_party_size_range CHECK (party_size BETWEEN 1 AND 50);
CREATE INDEX IF NOT EXISTS sale_invoices_created_by_idx ON public.sale_invoices(created_by);
CREATE TABLE public.invoice_participants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 invoice_id uuid NOT NULL REFERENCES public.sale_invoices(id) ON DELETE CASCADE,
 customer_id uuid REFERENCES public.customers(id),
 name text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invoice_participants_invoice_id_idx ON public.invoice_participants(invoice_id, created_at, id);
CREATE INDEX invoice_participants_customer_id_idx ON public.invoice_participants(customer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoice_participants TO authenticated;
GRANT ALL ON public.invoice_participants TO service_role;
ALTER TABLE public.invoice_participants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "roles read invoice headers" ON public.sale_invoices;
CREATE POLICY "roles read invoice headers" ON public.sale_invoices FOR SELECT TO authenticated USING (
 (select public.has_any_role((select auth.uid()), ARRAY['admin','finance','director']::public.app_role[])) OR
 ((select public.has_role((select auth.uid()),'staff')) AND created_by=(select auth.uid()))
);
GRANT UPDATE(party_size) ON public.sale_invoices TO authenticated;
CREATE POLICY "admin update invoice people" ON public.sale_invoices FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()),'admin'))) WITH CHECK ((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY "roles read participants" ON public.invoice_participants FOR SELECT TO authenticated USING (
 (select public.has_any_role((select auth.uid()), ARRAY['admin','finance','director']::public.app_role[])) OR
 ((select public.has_role((select auth.uid()),'staff')) AND invoice_id IN (SELECT id FROM public.sale_invoices WHERE created_by=(select auth.uid())))
);
CREATE POLICY "admin or recorder add participants" ON public.invoice_participants FOR INSERT TO authenticated WITH CHECK (
 (select public.has_role((select auth.uid()),'admin')) OR
 ((select public.has_role((select auth.uid()),'staff')) AND invoice_id IN (SELECT id FROM public.sale_invoices WHERE created_by=(select auth.uid())))
);
CREATE POLICY "admin update participants" ON public.invoice_participants FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()),'admin'))) WITH CHECK ((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY "admin delete participants" ON public.invoice_participants FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()),'admin')));
CREATE FUNCTION public.validate_invoice_participant() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.invoice_id IS DISTINCT FROM OLD.invoice_id THEN RAISE EXCEPTION 'Cannot move a participant to another invoice'; END IF;
 PERFORM 1 FROM public.sale_invoices WHERE id=NEW.invoice_id FOR UPDATE;
 NEW.name:=upper(btrim(NEW.name));
 IF NEW.name IS NULL OR NEW.name='' THEN RAISE EXCEPTION 'Participant name is required'; END IF;
 IF (SELECT count(*) FROM public.invoice_participants WHERE invoice_id=NEW.invoice_id AND id<>NEW.id)>=20 THEN RAISE EXCEPTION 'An invoice can have at most 20 participants'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_invoice_participant() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_invoice_participant BEFORE INSERT OR UPDATE ON public.invoice_participants FOR EACH ROW EXECUTE FUNCTION public.validate_invoice_participant();
CREATE OR REPLACE FUNCTION public.save_sale_invoice(p_rows jsonb, p_edit_id uuid DEFAULT NULL::uuid)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r public.sales_transactions; oldrow public.sales_transactions; rowjson jsonb; no text; dep text; inv uuid; n integer; group_size integer; participant jsonb; group_data jsonb;
BEGIN
 IF NOT public.has_any_role(auth.uid(), ARRAY['admin','staff']::public.app_role[]) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active) THEN RAISE EXCEPTION 'Not allowed to record sales'; END IF;
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invoice items required'; END IF;
 n:=jsonb_array_length(p_rows);
 IF n<1 OR n>100 THEN RAISE EXCEPTION 'Invoice needs 1 to 100 items'; END IF;
 dep:=p_rows->0->>'department'; no:=nullif(upper(btrim(p_rows->0->>'invoice_no')),'');
 IF NOT EXISTS(SELECT 1 FROM public.invoice_counters WHERE department=dep) THEN RAISE EXCEPTION 'Unknown department'; END IF;
 IF p_rows->0 ? 'party_size' THEN
  IF jsonb_typeof(p_rows->0->'party_size') IS DISTINCT FROM 'number' OR (p_rows->0->>'party_size') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Number of people must be a whole number from 1 to 50'; END IF;
  group_size:=(p_rows->0->>'party_size')::integer;
  IF group_size NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Number of people must be a whole number from 1 to 50'; END IF;
 END IF;
 IF p_rows->0 ? 'participants' THEN
  group_data:=p_rows->0->'participants';
  IF jsonb_typeof(group_data) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Participants must be a list'; END IF;
  IF jsonb_array_length(group_data)>20 THEN RAISE EXCEPTION 'An invoice can have at most 20 participants'; END IF;
  FOR participant IN SELECT value FROM jsonb_array_elements(group_data) LOOP
   IF jsonb_typeof(participant) IS DISTINCT FROM 'object' OR nullif(btrim(participant->>'name'),'') IS NULL THEN RAISE EXCEPTION 'Participant name is required'; END IF;
   IF nullif(participant->>'customer_id','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.customers WHERE id=(participant->>'customer_id')::uuid) THEN RAISE EXCEPTION 'Participant customer not found'; END IF;
  END LOOP;
 END IF;
 IF p_edit_id IS NOT NULL THEN
  IF n<>1 THEN RAISE EXCEPTION 'Edit one sale line at a time'; END IF;
  SELECT * INTO oldrow FROM public.sales_transactions WHERE id=p_edit_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sale not found'; END IF;
  IF dep<>oldrow.department THEN RAISE EXCEPTION 'Cannot move sale between departments'; END IF;
  inv:=oldrow.invoice_id;
  IF (group_size IS NOT NULL OR group_data IS NOT NULL) THEN
   IF inv IS NULL THEN RAISE EXCEPTION 'Imported sale has no invoice for people details'; END IF;
   PERFORM 1 FROM public.sale_invoices WHERE id=inv FOR UPDATE;
   IF NOT public.has_role(auth.uid(),'admin') AND NOT EXISTS(SELECT 1 FROM public.sale_invoices WHERE id=inv AND created_by=auth.uid()) THEN RAISE EXCEPTION 'You can only add people to invoices you recorded'; END IF;
   IF group_data IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') AND EXISTS(SELECT 1 FROM public.invoice_participants WHERE invoice_id=inv) THEN RAISE EXCEPTION 'Only an admin can change existing participants'; END IF;
  END IF;
  IF no IS DISTINCT FROM oldrow.invoice_no AND NOT public.has_role(auth.uid(),'admin') AND dep<>'FOOD' THEN RAISE EXCEPTION 'Only an admin can change invoice numbers'; END IF;
 ELSE
  IF no IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') AND dep<>'FOOD' THEN RAISE EXCEPTION 'Staff invoice numbers are automatic'; END IF;
  IF no IS NULL AND dep='FOOD' AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Inv / CS # is required for Food'; END IF;
  IF no IS NULL THEN no:=public.next_invoice_no(dep); END IF;
 END IF;
 IF no IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(no,0));
  IF (p_edit_id IS NULL OR no IS DISTINCT FROM oldrow.invoice_no) AND (EXISTS(SELECT 1 FROM public.sales_transactions WHERE invoice_no=no) OR EXISTS(SELECT 1 FROM public.sale_invoices WHERE invoice_no=no AND id IS DISTINCT FROM inv)) THEN RAISE EXCEPTION 'Invoice number % is already used',no; END IF;
 END IF;
 IF p_edit_id IS NULL THEN
  INSERT INTO public.sale_invoices(invoice_no,department,party_size) VALUES(no,dep,coalesce(group_size,1)) RETURNING id INTO inv;
 ELSIF inv IS NOT NULL AND no IS DISTINCT FROM oldrow.invoice_no THEN
  IF no IS NULL THEN RAISE EXCEPTION 'Invoice number required'; END IF;
  UPDATE public.sale_invoices SET invoice_no=no WHERE id=inv;
  UPDATE public.sales_transactions SET invoice_no=no WHERE invoice_id=inv;
 END IF;
 IF p_edit_id IS NOT NULL AND group_size IS NOT NULL THEN UPDATE public.sale_invoices SET party_size=group_size WHERE id=inv; END IF;
 IF group_data IS NOT NULL THEN
  IF p_edit_id IS NOT NULL THEN DELETE FROM public.invoice_participants WHERE invoice_id=inv; END IF;
  INSERT INTO public.invoice_participants(invoice_id,customer_id,name)
  SELECT inv,nullif(value->>'customer_id','')::uuid,upper(btrim(value->>'name')) FROM jsonb_array_elements(group_data);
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
END $function$;