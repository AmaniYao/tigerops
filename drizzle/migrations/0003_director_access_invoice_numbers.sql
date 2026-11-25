CREATE POLICY "director read sales" ON public.sales_transactions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'director'));
CREATE POLICY "director read customers" ON public.customers FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'director'));
CREATE POLICY "director read payments" ON public.payments_log FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'director'));
CREATE POLICY "director read followups" ON public.debt_followups FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'director'));
CREATE POLICY "director read config" ON public.app_config FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'director'));
CREATE POLICY "director read settings" ON public.system_settings FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'director'));
CREATE POLICY "director read prices" ON public.price_catalog FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'director'));
CREATE POLICY "director read expenses" ON public.expenses_and_stock FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'director'));

ALTER TABLE public.sales_transactions ADD COLUMN IF NOT EXISTS recorded_by_name text;

CREATE TABLE public.invoice_counters (
  department text PRIMARY KEY,
  prefix text NOT NULL UNIQUE,
  last_no integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.invoice_counters TO authenticated;
GRANT ALL ON public.invoice_counters TO service_role;
ALTER TABLE public.invoice_counters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed-in read counters" ON public.invoice_counters FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), array['admin','finance','staff','director']::public.app_role[]));

INSERT INTO public.invoice_counters(department, prefix) VALUES
 ('FOOD','FOO'),('BEVERAGES','BEV'),('COFFEE AND ICECREAM','COF'),
 ('POOL & PILLOW, SWIM','POO'),('PADEL','PAD'),('MULTIPURPOSE','MUL');

UPDATE public.invoice_counters c SET last_no = coalesce((
  SELECT max(substring(s.invoice_no from '^[A-Z]{3}-([0-9]{6})$')::int)
  FROM public.sales_transactions s WHERE s.invoice_no LIKE c.prefix || '-%'), 0);

CREATE OR REPLACE FUNCTION public.next_invoice_no(p_department text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  IF NOT public.has_any_role(auth.uid(), array['admin','staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'Not allowed to record sales';
  END IF;
  LOOP
    UPDATE public.invoice_counters SET last_no = last_no + 1
      WHERE department = p_department RETURNING prefix, last_no INTO r;
    IF NOT FOUND THEN RAISE EXCEPTION 'Unknown department %', p_department; END IF;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.sales_transactions
      WHERE invoice_no = r.prefix || '-' || lpad(r.last_no::text, 6, '0'));
  END LOOP;
  RETURN r.prefix || '-' || lpad(r.last_no::text, 6, '0');
END $$;
REVOKE ALL ON FUNCTION public.next_invoice_no(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.next_invoice_no(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.sale_audit_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := coalesce(auth.uid(), NEW.created_by);
    NEW.created_at := now();
    IF auth.uid() IS NOT NULL THEN
      SELECT coalesce(nullif(full_name,''), email) INTO NEW.recorded_by_name FROM public.profiles WHERE id = auth.uid();
    END IF;
  ELSE
    NEW.created_by := OLD.created_by;
    NEW.created_at := OLD.created_at;
    NEW.recorded_by_name := OLD.recorded_by_name;
    IF NEW.invoice_no IS DISTINCT FROM OLD.invoice_no AND auth.uid() IS NOT NULL
       AND NOT public.has_role(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Only an admin can change an invoice number';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_sale_audit BEFORE INSERT OR UPDATE ON public.sales_transactions
  FOR EACH ROW EXECUTE FUNCTION public.sale_audit_fields();
CREATE INDEX IF NOT EXISTS sales_invoice_no_idx ON public.sales_transactions(invoice_no);