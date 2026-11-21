
create or replace function public.reconciliation_checks(p_start date, p_end date)
returns table (department text, tx_count bigint, overpaid_count bigint, overpaid_amount numeric,
  unnamed_debt_count bigint, unnamed_debt_amount numeric, comp_unpaid_count bigint, comp_unpaid_amount numeric,
  price_mismatch_count bigint, price_mismatch_amount numeric)
language sql stable set search_path = public as $$
  select s.department, count(*),
    count(*) filter (where s.balance_check < 0),
    coalesce(-sum(s.balance_check) filter (where s.balance_check < 0),0),
    count(*) filter (where s.balance_check > 0 and s.customer_name_upper = ''),
    coalesce(sum(s.balance_check) filter (where s.balance_check > 0 and s.customer_name_upper = ''),0),
    count(*) filter (where s.balance_check > 0 and s.is_complimentary),
    coalesce(sum(s.balance_check) filter (where s.balance_check > 0 and s.is_complimentary),0),
    count(*) filter (where s.unit_price > 0 and abs(s.total_net - (s.qty * s.unit_price - s.discount)) > 1),
    coalesce(sum(abs(s.total_net - (s.qty * s.unit_price - s.discount))) filter (where s.unit_price > 0 and abs(s.total_net - (s.qty * s.unit_price - s.discount)) > 1),0)
  from public.sales_transactions s
  where s.tx_date between p_start and p_end
  group by s.department
$$;
grant execute on function public.reconciliation_checks(date,date) to authenticated;
