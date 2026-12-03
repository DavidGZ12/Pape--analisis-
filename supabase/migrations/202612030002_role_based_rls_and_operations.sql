-- Replace permissive bootstrap policies with role-aware policies.
alter type public.app_role add value if not exists 'admin';

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_owner_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_app_role() in ('owner', 'admin'), false)
$$;

-- Remove broad bootstrap policies before applying least-privilege rules.
drop policy if exists "authenticated read profiles" on public.profiles;
drop policy if exists "authenticated manage categories" on public.categories;
drop policy if exists "authenticated manage suppliers" on public.suppliers;
drop policy if exists "authenticated manage products" on public.products;
drop policy if exists "authenticated manage sales" on public.sales;
drop policy if exists "authenticated manage sale items" on public.sale_items;
drop policy if exists "authenticated manage stock movements" on public.stock_movements;
drop policy if exists "authenticated manage financial entries" on public.financial_entries;
drop policy if exists "authenticated manage cash sessions" on public.cash_sessions;

create policy "profiles read self or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_owner_or_admin());
create policy "profiles admin update" on public.profiles
  for update to authenticated using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());

create policy "catalog read authenticated" on public.categories for select to authenticated using (true);
create policy "catalog manage admin" on public.categories for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "suppliers read authenticated" on public.suppliers for select to authenticated using (true);
create policy "suppliers manage admin" on public.suppliers for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "products read authenticated" on public.products for select to authenticated using (true);
create policy "products manage admin" on public.products for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());

create policy "sales read own or admin" on public.sales for select to authenticated
  using (cashier_id = auth.uid() or public.is_owner_or_admin());
create policy "sales manage admin" on public.sales for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "sale items read own or admin" on public.sale_items for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id and (s.cashier_id = auth.uid() or public.is_owner_or_admin())));
create policy "sale items manage admin" on public.sale_items for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());

create policy "stock movements admin read" on public.stock_movements for select to authenticated
  using (public.is_owner_or_admin());
create policy "stock movements admin manage" on public.stock_movements for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "financial entries admin only" on public.financial_entries for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "cash sessions own or admin read" on public.cash_sessions for select to authenticated
  using (opened_by = auth.uid() or public.is_owner_or_admin());
create policy "cash sessions admin manage" on public.cash_sessions for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id),
  reference text,
  status text not null default 'received' check (status in ('draft','received','cancelled')),
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  created_by uuid not null references public.profiles(id),
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz
);
create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchase_orders(id),
  product_id uuid not null references public.products(id),
  quantity numeric(14,3) not null check (quantity > 0),
  unit_cost numeric(14,4) not null check (unit_cost >= 0),
  line_total numeric(14,2) not null check (line_total >= 0)
);
create table public.services (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  sale_price numeric(14,4) not null check (sale_price >= 0),
  is_active boolean not null default true
);
create table public.returns (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id),
  processed_by uuid not null references public.profiles(id),
  reason text not null,
  amount numeric(14,2) not null check (amount >= 0),
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now()
);
create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true
);
create table public.price_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  old_price numeric(14,4) not null,
  new_price numeric(14,4) not null,
  changed_by uuid not null references public.profiles(id),
  changed_at timestamptz not null default now()
);
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  table_name text not null,
  row_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

alter table public.purchase_orders enable row level security;
alter table public.purchase_items enable row level security;
alter table public.services enable row level security;
alter table public.returns enable row level security;
alter table public.payment_methods enable row level security;
alter table public.price_history enable row level security;
alter table public.audit_log enable row level security;

create policy "purchases admin only" on public.purchase_orders for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "purchase items admin only" on public.purchase_items for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "services read authenticated" on public.services for select to authenticated using (true);
create policy "services manage admin" on public.services for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "returns admin only" on public.returns for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "payment methods read authenticated" on public.payment_methods for select to authenticated using (true);
create policy "payment methods manage admin" on public.payment_methods for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "price history admin only" on public.price_history for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "audit log admin read" on public.audit_log for select to authenticated
  using (public.is_owner_or_admin());

-- No client-side write policy for sales, purchases, returns or stock.
-- Add audited SECURITY DEFINER RPCs for atomic operations before enabling live POS.
