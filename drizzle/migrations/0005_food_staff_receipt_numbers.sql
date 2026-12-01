CREATE OR REPLACE FUNCTION public.save_sale_invoice(p_rows jsonb, p_edit_id uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.sales_transactions; oldrow public.sales_transactions; rowjson jsonb; no text; dep text; inv uuid; n integer;
BEGIN
 IF NOT public.has_any_role(auth.uid(), ARRAY['admin','staff']::public.app_role[]) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active) THEN RAISE EXCEPTION 'Not allowed to record sales'; END IF;
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invoice items required'; END IF;
 n:=jsonb_array_length(p_rows);
 IF n<1 OR n>100 THEN RAISE EXCEPTION 'Invoice needs 1 to 100 items'; END IF;
 dep:=p_rows->0->>'department'; no:=nullif(upper(btrim(p_rows->0->>'invoice_no')),'');
 IF NOT EXISTS(SELECT 1 FROM public.invoice_counters WHERE department=dep) THEN RAISE EXCEPTION 'Unknown department'; END IF;
 IF p_edit_id IS NOT NULL THEN
  IF n<>1 THEN RAISE EXCEPTION 'Edit one sale line at a time'; END IF;
  SELECT * INTO oldrow FROM public.sales_transactions WHERE id=p_edit_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sale not found'; END IF;
  IF dep<>oldrow.department THEN RAISE EXCEPTION 'Cannot move sale between departments'; END IF;
  inv:=oldrow.invoice_id;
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
END $function$;

CREATE OR REPLACE FUNCTION public.sale_audit_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
   IF NOT public.has_role(auth.uid(),'admin') AND NEW.department<>'FOOD' THEN RAISE EXCEPTION 'Only an admin can change an invoice number'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended(coalesce(NEW.invoice_no,''),0));
   IF EXISTS(SELECT 1 FROM public.sales_transactions s WHERE s.invoice_no=NEW.invoice_no AND s.id<>NEW.id AND (NEW.invoice_id IS NULL OR s.invoice_id IS DISTINCT FROM NEW.invoice_id)) THEN RAISE EXCEPTION 'Invoice number % is already used', NEW.invoice_no; END IF;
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
END $function$;