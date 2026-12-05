DROP POLICY IF EXISTS "all roles read expenses" ON public.expenses_and_stock;
DROP POLICY IF EXISTS "all roles add expenses" ON public.expenses_and_stock;
DROP POLICY IF EXISTS "all roles edit expenses" ON public.expenses_and_stock;
CREATE POLICY "admin/finance read expenses" ON public.expenses_and_stock FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['admin','finance']::public.app_role[]));
CREATE POLICY "admin/finance add expenses" ON public.expenses_and_stock FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['admin','finance']::public.app_role[]));
CREATE POLICY "admin/finance edit expenses" ON public.expenses_and_stock FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['admin','finance']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['admin','finance']::public.app_role[]));

DROP POLICY IF EXISTS "finance/admin add payments" ON public.payments_log;
DROP POLICY IF EXISTS "finance/admin edit payments" ON public.payments_log;
CREATE POLICY "admin add payments" ON public.payments_log FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admin edit payments" ON public.payments_log FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "all roles add customers" ON public.customers;
DROP POLICY IF EXISTS "finance/admin edit customers" ON public.customers;
CREATE POLICY "admin/staff add customers" ON public.customers FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['admin','staff']::public.app_role[]));
CREATE POLICY "admin edit customers" ON public.customers FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "finance/admin manage followups" ON public.debt_followups;
CREATE POLICY "admin manage followups" ON public.debt_followups FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.expense_summary(p_start date, p_end date)
RETURNS TABLE(entry_type text, category text, department text, entries bigint, amount_in numeric, amount_out numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.has_any_role(auth.uid(), ARRAY['admin','finance','director']::public.app_role[]) THEN RAISE EXCEPTION 'Access denied'; END IF;
 RETURN QUERY SELECT e.entry_type, coalesce(e.category,''), coalesce(e.department,''), count(*), coalesce(sum(e.amount_in),0), coalesce(sum(e.amount_out),0)
 FROM public.expenses_and_stock e WHERE e.entry_date BETWEEN p_start AND p_end GROUP BY 1,2,3;
END $$;
REVOKE ALL ON FUNCTION public.expense_summary(date,date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.expense_summary(date,date) TO authenticated;