ALTER POLICY "all roles read sales" ON public.sales_transactions USING (
 public.has_any_role(auth.uid(), ARRAY['admin','finance']::public.app_role[])
 OR (public.has_role(auth.uid(),'staff') AND recorded_by_user_id = auth.uid() AND created_at >= now() - interval '24 hours' AND created_at <= now())
);
CREATE INDEX IF NOT EXISTS sales_recorder_created_at_idx ON public.sales_transactions (recorded_by_user_id, created_at DESC);
CREATE OR REPLACE FUNCTION public.staff_sales_today(p_department text)
RETURNS TABLE(total_sold numeric, cash numeric, airtel numeric, bank numeric, credit numeric)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
 SELECT coalesce(sum(s.total_net),0), coalesce(sum(s.paid_cash),0), coalesce(sum(s.paid_airtel),0), coalesce(sum(s.paid_bank),0),
 coalesce(sum(greatest(s.balance_check,0)) FILTER (WHERE NOT coalesce(s.is_complimentary,false) AND coalesce(s.match_key,'') <> '' AND upper(s.customer_name_upper) !~ '(MANAGEMENT|COMPLIMENTARY|VOLUNTEER)'),0)
 FROM public.sales_transactions s
 WHERE public.has_role(auth.uid(),'staff')
 AND s.recorded_by_user_id = auth.uid()
 AND s.department = p_department
 AND s.created_at >= (date_trunc('day',now() AT TIME ZONE 'Africa/Blantyre') AT TIME ZONE 'Africa/Blantyre')
 AND s.created_at < ((date_trunc('day',now() AT TIME ZONE 'Africa/Blantyre') + interval '1 day') AT TIME ZONE 'Africa/Blantyre')
 AND s.created_at <= now()
$$;
REVOKE ALL ON FUNCTION public.staff_sales_today(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_sales_today(text) TO authenticated, service_role;