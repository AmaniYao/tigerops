
-- ROLES ----------------------------------------------------------------
create type public.app_role as enum ('admin','finance','staff');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select, insert, update, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles r join public.profiles p on p.id = r.user_id
    where r.user_id = _user_id and r.role = _role and p.is_active
  )
$$;

create or replace function public.has_any_role(_user_id uuid, _roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles r join public.profiles p on p.id = r.user_id
    where r.user_id = _user_id and r.role = any(_roles) and p.is_active
  )
$$;

create policy "own profile or admin" on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy "admin updates profiles" on public.profiles for update to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create policy "own roles or admin" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "admin inserts roles" on public.user_roles for insert to authenticated
  with check (public.has_role(auth.uid(),'admin'));
create policy "admin updates roles" on public.user_roles for update to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create policy "admin deletes roles" on public.user_roles for delete to authenticated
  using (public.has_role(auth.uid(),'admin'));

-- prevent users from flipping their own is_active
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_active is distinct from old.is_active and not public.has_role(auth.uid(),'admin') then
    new.is_active := old.is_active;
  end if;
  return new;
end $$;
create trigger trg_protect_profile before update on public.profiles
  for each row execute function public.protect_profile_fields();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- HELPERS --------------------------------------------------------------
create or replace function public.name_key(_name text)
returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(_name,''), '[.\s]', '', 'g'))
$$;

-- CUSTOMERS ------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null unique,
  match_key text generated always as (public.name_key(customer_name)) stored,
  phone text,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.customers (match_key);
grant select, insert, update, delete on public.customers to authenticated;
grant all on public.customers to service_role;
alter table public.customers enable row level security;
create policy "all roles read customers" on public.customers for select to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance','staff']::public.app_role[]));
create policy "all roles add customers" on public.customers for insert to authenticated
  with check (public.has_any_role(auth.uid(), array['admin','finance','staff']::public.app_role[]));
create policy "finance/admin edit customers" on public.customers for update to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance']::public.app_role[]));
create policy "admin delete customers" on public.customers for delete to authenticated
  using (public.has_role(auth.uid(),'admin'));

create or replace function public.upper_customer_name()
returns trigger language plpgsql as $$
begin
  new.customer_name := upper(btrim(regexp_replace(new.customer_name, '\s+', ' ', 'g')));
  return new;
end $$;
create trigger trg_customers_upper before insert or update on public.customers
  for each row execute function public.upper_customer_name();

-- PRICE CATALOG --------------------------------------------------------
create table public.price_catalog (
  id uuid primary key default gen_random_uuid(),
  department text not null check (department in ('FOOD','BEVERAGES','COFFEE AND ICECREAM','POOL & PILLOW, SWIM','PADEL','MULTIPURPOSE')),
  item_name text not null,
  unit_price numeric not null default 0,
  discount numeric not null default 0,
  category text,
  pricing_model text,
  court_type text,
  day_type text,
  time_slot text,
  effective_date date not null default current_date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.price_catalog (department, item_name);
grant select, insert, update, delete on public.price_catalog to authenticated;
grant all on public.price_catalog to service_role;
alter table public.price_catalog enable row level security;
create policy "all roles read prices" on public.price_catalog for select to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance','staff']::public.app_role[]));
create policy "admin insert prices" on public.price_catalog for insert to authenticated
  with check (public.has_role(auth.uid(),'admin'));
create policy "admin update prices" on public.price_catalog for update to authenticated
  using (public.has_role(auth.uid(),'admin'));
create policy "admin delete prices" on public.price_catalog for delete to authenticated
  using (public.has_role(auth.uid(),'admin'));

-- SALES ----------------------------------------------------------------
create table public.sales_transactions (
  id uuid primary key default gen_random_uuid(),
  tx_date date not null default current_date,
  invoice_no text,
  department text not null check (department in ('FOOD','BEVERAGES','COFFEE AND ICECREAM','POOL & PILLOW, SWIM','PADEL','MULTIPURPOSE')),
  customer_id uuid references public.customers(id) on delete set null,
  customer_name_upper text not null default '',
  match_key text generated always as (public.name_key(customer_name_upper)) stored,
  is_complimentary boolean generated always as (customer_name_upper ~ '(MANAGEMENT|COMPLIMENTARY|VOLUNTEER)') stored,
  item_name text not null,
  qty numeric not null default 1,
  hours numeric,
  court_type text,
  day_type text,
  time_slot text,
  unit_price numeric not null default 0,
  discount numeric not null default 0,
  net_amount numeric not null default 0,
  total_net numeric not null default 0,
  paid_cash numeric not null default 0,
  paid_airtel numeric not null default 0,
  paid_bank numeric not null default 0,
  paid_dr_credit numeric not null default 0,
  balance_check numeric generated always as (total_net - (paid_cash + paid_airtel + paid_bank + paid_dr_credit)) stored,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.sales_transactions (tx_date);
create index on public.sales_transactions (department, tx_date);
create index on public.sales_transactions (match_key);
grant select, insert, update, delete on public.sales_transactions to authenticated;
grant all on public.sales_transactions to service_role;
alter table public.sales_transactions enable row level security;
create policy "all roles read sales" on public.sales_transactions for select to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance','staff']::public.app_role[]));
create policy "staff/admin add sales" on public.sales_transactions for insert to authenticated
  with check (public.has_any_role(auth.uid(), array['admin','staff']::public.app_role[]));
create policy "staff/admin edit sales" on public.sales_transactions for update to authenticated
  using (public.has_any_role(auth.uid(), array['admin','staff']::public.app_role[]));
create policy "admin delete sales" on public.sales_transactions for delete to authenticated
  using (public.has_role(auth.uid(),'admin'));

create or replace function public.normalize_tx_customer()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.customer_name_upper := upper(btrim(regexp_replace(coalesce(new.customer_name_upper,''), '\s+', ' ', 'g')));
  if new.customer_name_upper <> '' then
    select id into new.customer_id from public.customers where match_key = public.name_key(new.customer_name_upper) limit 1;
  else
    new.customer_id := null;
  end if;
  return new;
end $$;
create trigger trg_sales_customer before insert or update of customer_name_upper on public.sales_transactions
  for each row execute function public.normalize_tx_customer();

-- PAYMENTS -------------------------------------------------------------
create table public.payments_log (
  id uuid primary key default gen_random_uuid(),
  payment_date date not null default current_date,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name_upper text not null,
  match_key text generated always as (public.name_key(customer_name_upper)) stored,
  amount numeric not null check (amount > 0),
  method text not null default 'Cash',
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.payments_log (match_key);
grant select, insert, update, delete on public.payments_log to authenticated;
grant all on public.payments_log to service_role;
alter table public.payments_log enable row level security;
create policy "finance/admin read payments" on public.payments_log for select to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance']::public.app_role[]));
create policy "finance/admin add payments" on public.payments_log for insert to authenticated
  with check (public.has_any_role(auth.uid(), array['admin','finance']::public.app_role[]));
create policy "finance/admin edit payments" on public.payments_log for update to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance']::public.app_role[]));
create policy "admin delete payments" on public.payments_log for delete to authenticated
  using (public.has_role(auth.uid(),'admin'));
create trigger trg_payments_customer before insert or update of customer_name_upper on public.payments_log
  for each row execute function public.normalize_tx_customer();

-- EXPENSES / STOCK / FLOAT / ADVANCE -----------------------------------
create table public.expenses_and_stock (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null default current_date,
  entry_type text not null check (entry_type in ('stock_movement','automatic_expenditure','operational_expense','float_movement','advance_liability')),
  department text,
  category text,
  item_or_desc text not null,
  recipient text,
  qty numeric,
  unit_cost numeric,
  amount_in numeric not null default 0,
  amount_out numeric not null default 0,
  payment_method text,
  approved_by text,
  recorded_by text,
  customer_name_upper text,
  sessions_total int,
  sessions_used int,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.expenses_and_stock (entry_type, entry_date);
grant select, insert, update, delete on public.expenses_and_stock to authenticated;
grant all on public.expenses_and_stock to service_role;
alter table public.expenses_and_stock enable row level security;
create policy "all roles read expenses" on public.expenses_and_stock for select to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance','staff']::public.app_role[]));
create policy "all roles add expenses" on public.expenses_and_stock for insert to authenticated
  with check (public.has_any_role(auth.uid(), array['admin','finance','staff']::public.app_role[]));
create policy "all roles edit expenses" on public.expenses_and_stock for update to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance','staff']::public.app_role[]));
create policy "admin delete expenses" on public.expenses_and_stock for delete to authenticated
  using (public.has_role(auth.uid(),'admin'));

-- DEBT FOLLOW-UPS ------------------------------------------------------
create table public.debt_followups (
  match_key text primary key,
  last_contacted date,
  next_action text,
  notes text,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.debt_followups to authenticated;
grant all on public.debt_followups to service_role;
alter table public.debt_followups enable row level security;
create policy "finance/admin manage followups" on public.debt_followups for all to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance']::public.app_role[]))
  with check (public.has_any_role(auth.uid(), array['admin','finance']::public.app_role[]));

-- SETTINGS -------------------------------------------------------------
create table public.system_settings (
  id uuid primary key default gen_random_uuid(),
  reporting_month date not null unique,
  monthly_sales_target numeric not null default 0,
  monthly_expense_budget numeric not null default 0,
  cutoff_date date
);
grant select, insert, update, delete on public.system_settings to authenticated;
grant all on public.system_settings to service_role;
alter table public.system_settings enable row level security;
create policy "all roles read settings" on public.system_settings for select to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance','staff']::public.app_role[]));
create policy "admin manage settings" on public.system_settings for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table public.app_config (
  id int primary key default 1 check (id = 1),
  opening_float numeric not null default 0,
  low_stock_threshold numeric not null default 10,
  grace_days int not null default 7,
  high_priority_days int not null default 30,
  company_phone text,
  reminder_template text not null default 'Dear {Customer}, your outstanding balance of {Amount} from {Date} is now {Days} days overdue. Please settle at your earliest convenience. Thank you — Tiger Sports.',
  default_sales_target numeric not null default 150000000,
  default_expense_budget numeric not null default 5000000
);
grant select, insert, update on public.app_config to authenticated;
grant all on public.app_config to service_role;
alter table public.app_config enable row level security;
create policy "all roles read config" on public.app_config for select to authenticated
  using (public.has_any_role(auth.uid(), array['admin','finance','staff']::public.app_role[]));
create policy "admin manage config" on public.app_config for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
insert into public.app_config (id, opening_float) values (1, 805792);

-- VIEWS ----------------------------------------------------------------
create view public.debt_lines with (security_invoker = on) as
with d as (
  select s.id, s.tx_date, s.department, s.invoice_no, s.customer_id,
         case when s.customer_name_upper = '' then '(NO NAME)' else s.customer_name_upper end as customer_name,
         s.match_key, s.item_name, s.balance_check as amount, s.created_at
  from public.sales_transactions s
  where s.balance_check > 0 and not s.is_complimentary
), c as (
  select d.*, sum(d.amount) over (partition by d.match_key order by d.tx_date, d.created_at, d.id rows unbounded preceding) as cum
  from d
), p as (
  select match_key, sum(amount) as paid from public.payments_log group by match_key
)
select c.id, c.tx_date, c.department, c.invoice_no, c.customer_id, c.customer_name, c.match_key, c.item_name, c.amount,
  case when c.match_key = '' then 0 else least(c.amount, greatest(0, coalesce(p.paid,0) - (c.cum - c.amount))) end as settled,
  c.amount - case when c.match_key = '' then 0 else least(c.amount, greatest(0, coalesce(p.paid,0) - (c.cum - c.amount))) end as outstanding,
  (current_date - c.tx_date) as days_old
from c left join p on p.match_key = c.match_key;

create view public.customer_balances with (security_invoker = on) as
with l as (
  select match_key, max(customer_name) as customer_name, sum(amount) as total_debt, sum(settled) as total_settled,
    sum(outstanding) as outstanding,
    count(*) filter (where outstanding > 0) as active_lines,
    min(tx_date) filter (where outstanding > 0) as oldest_active_date,
    max(tx_date) as last_debt_date,
    sum(outstanding) filter (where outstanding > 0 and days_old <= 7) as age_0_7,
    sum(outstanding) filter (where outstanding > 0 and days_old between 8 and 30) as age_8_30,
    sum(outstanding) filter (where outstanding > 0 and days_old between 31 and 60) as age_31_60,
    sum(outstanding) filter (where outstanding > 0 and days_old > 60) as age_61_plus
  from public.debt_lines group by match_key
), p as (
  select match_key, max(customer_name_upper) as customer_name, sum(amount) as paid, max(payment_date) as last_payment_date
  from public.payments_log group by match_key
)
select coalesce(l.match_key, p.match_key) as match_key,
  coalesce(l.customer_name, p.customer_name) as customer_name,
  coalesce(l.total_debt,0) as total_debt,
  coalesce(p.paid,0) as total_paid,
  coalesce(l.total_settled,0) as total_settled,
  coalesce(l.outstanding,0) as outstanding,
  greatest(coalesce(p.paid,0) - coalesce(l.total_debt,0), 0) as credit_balance,
  coalesce(l.active_lines,0) as active_lines,
  l.oldest_active_date,
  case when l.oldest_active_date is null then 0 else current_date - l.oldest_active_date end as days_overdue,
  l.last_debt_date, p.last_payment_date,
  coalesce(l.age_0_7,0) as age_0_7, coalesce(l.age_8_30,0) as age_8_30,
  coalesce(l.age_31_60,0) as age_31_60, coalesce(l.age_61_plus,0) as age_61_plus
from l full outer join p on p.match_key = l.match_key;

create view public.stock_levels with (security_invoker = on) as
with m as (
  select coalesce(department,'BEVERAGES') as department, item_or_desc as product, lower(btrim(item_or_desc)) as k,
    sum(case when category = 'OPENING' then coalesce(qty,0) else 0 end) as opening_stock,
    sum(case when category = 'OPENING' then 0 else coalesce(qty,0) end) as stock_in,
    max(unit_cost) as unit_cost
  from public.expenses_and_stock where entry_type = 'stock_movement'
  group by 1, 2, 3
), s as (
  select department, lower(btrim(item_name)) as k, sum(qty) as sold
  from public.sales_transactions group by 1, 2
), pr as (
  select distinct on (department, lower(btrim(item_name))) department, lower(btrim(item_name)) as k, unit_price
  from public.price_catalog where is_active order by department, lower(btrim(item_name)), effective_date desc
)
select m.department, m.product, coalesce(pr.unit_price, m.unit_cost, 0) as unit_price,
  m.opening_stock, m.stock_in, coalesce(s.sold,0) as sold,
  m.opening_stock + m.stock_in - coalesce(s.sold,0) as remaining,
  (m.opening_stock + m.stock_in - coalesce(s.sold,0)) * coalesce(pr.unit_price, m.unit_cost, 0) as stock_value
from m
left join s on s.department = m.department and s.k = m.k
left join pr on pr.department = m.department and pr.k = m.k;

grant select on public.debt_lines, public.customer_balances, public.stock_levels to authenticated;

-- REPORT FUNCTIONS (run as caller; RLS applies) ------------------------
create or replace function public.dept_summary(p_start date, p_end date)
returns table (department text, tx_count bigint, total_sales numeric, cash numeric, airtel numeric, bank numeric, dr numeric,
  total_settled numeric, unsettled numeric, debt_created numeric, complimentary numeric, overpaid numeric)
language sql stable set search_path = public as $$
  select s.department, count(*),
    coalesce(sum(s.total_net),0), coalesce(sum(s.paid_cash),0), coalesce(sum(s.paid_airtel),0), coalesce(sum(s.paid_bank),0), coalesce(sum(s.paid_dr_credit),0),
    coalesce(sum(s.paid_cash + s.paid_airtel + s.paid_bank + s.paid_dr_credit),0),
    coalesce(sum(s.balance_check),0),
    coalesce(sum(s.balance_check) filter (where s.balance_check > 0 and not s.is_complimentary),0),
    coalesce(sum(s.balance_check) filter (where s.balance_check > 0 and s.is_complimentary),0),
    coalesce(-sum(s.balance_check) filter (where s.balance_check < 0),0)
  from public.sales_transactions s
  where s.tx_date between p_start and p_end
  group by s.department
$$;

create or replace function public.monthly_sales()
returns table (month date, department text, total_sales numeric, total_settled numeric, debt_created numeric)
language sql stable set search_path = public as $$
  select date_trunc('month', s.tx_date)::date, s.department, sum(s.total_net),
    sum(s.paid_cash + s.paid_airtel + s.paid_bank + s.paid_dr_credit),
    coalesce(sum(s.balance_check) filter (where s.balance_check > 0 and not s.is_complimentary),0)
  from public.sales_transactions s group by 1, 2 order by 1, 2
$$;

create or replace function public.daily_sales(p_start date, p_end date)
returns table (day date, total_sales numeric)
language sql stable set search_path = public as $$
  select s.tx_date, sum(s.total_net) from public.sales_transactions s
  where s.tx_date between p_start and p_end group by 1 order by 1
$$;

create or replace function public.customer_revenue(p_start date, p_end date)
returns table (match_key text, customer_name text, department text, tx_count bigint, total_spend numeric, unpaid numeric)
language sql stable set search_path = public as $$
  select s.match_key, max(s.customer_name_upper), s.department, count(*), sum(s.total_net),
    coalesce(sum(s.balance_check) filter (where s.balance_check > 0),0)
  from public.sales_transactions s
  where s.tx_date between p_start and p_end and s.match_key <> '' and not s.is_complimentary
  group by s.match_key, s.department
$$;

create or replace function public.expense_summary(p_start date, p_end date)
returns table (entry_type text, category text, department text, entries bigint, amount_in numeric, amount_out numeric)
language sql stable set search_path = public as $$
  select e.entry_type, coalesce(e.category,''), coalesce(e.department,''), count(*), coalesce(sum(e.amount_in),0), coalesce(sum(e.amount_out),0)
  from public.expenses_and_stock e
  where e.entry_date between p_start and p_end
  group by 1, 2, 3
$$;

create or replace function public.payment_summary(p_start date, p_end date)
returns table (method text, payments bigint, amount numeric, prior_period_amount numeric)
language sql stable set search_path = public as $$
  select p.method, count(*), sum(p.amount), 0::numeric
  from public.payments_log p where p.payment_date between p_start and p_end group by 1
$$;

create or replace function public.item_sales(p_department text, p_start date, p_end date)
returns table (item_name text, qty numeric, total_sales numeric)
language sql stable set search_path = public as $$
  select s.item_name, sum(s.qty), sum(s.total_net) from public.sales_transactions s
  where s.department = p_department and s.tx_date between p_start and p_end
  group by 1 order by 3 desc
$$;

grant execute on function public.dept_summary(date,date), public.monthly_sales(), public.daily_sales(date,date),
  public.customer_revenue(date,date), public.expense_summary(date,date), public.payment_summary(date,date),
  public.item_sales(text,date,date), public.has_role(uuid, public.app_role), public.has_any_role(uuid, public.app_role[]),
  public.name_key(text) to authenticated;
