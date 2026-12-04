-- Phase 5 foundation. Apply only after the three unapplied migrations above.
-- This migration is designed for a dedicated Supabase project; CI uses an isolated PostgreSQL fixture.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Every new authenticated account receives the least-privileged role.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles(id,display_name,role)
  values(new.id,coalesce(new.raw_user_meta_data->>'name',''),'seller')
  on conflict(id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_leon_bauer on auth.users;
create trigger on_auth_user_created_leon_bauer
after insert on auth.users
for each row execute function public.handle_new_auth_user();

insert into public.profiles(id,display_name,role)
select u.id,coalesce(u.raw_user_meta_data->>'name',''),'seller'
from auth.users u
on conflict(id) do nothing;

alter table public.purchase_orders add column if not exists payment_method text not null default 'cash'
  check (payment_method in ('cash','card','transfer'));
alter table public.financial_entries add column if not exists idempotency_key uuid unique;
alter table public.cash_sessions add column if not exists close_snapshot jsonb;
alter table public.cash_sessions add constraint cash_close_snapshot_complete
  check ((closed_at is null and counted_amount is null and expected_amount is null and close_snapshot is null)
      or (closed_at is not null and counted_amount is not null and expected_amount is not null and close_snapshot is not null));

create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.cash_sessions(id),
  kind text not null check (kind in ('sale','expense','purchase','income','capital','withdrawal','refund')),
  flow text not null check (flow in ('inflow','outflow')),
  payment_method text not null check (payment_method in ('cash','card','transfer')),
  amount numeric(14,2) not null check (amount > 0 and amount <= 999999999999.99),
  reference_id uuid not null,
  idempotency_key uuid not null unique,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.return_items (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.returns(id),
  sale_item_id uuid not null references public.sale_items(id),
  quantity numeric(14,3) not null check (quantity > 0),
  refund_amount numeric(14,2) not null check (refund_amount >= 0),
  created_at timestamptz not null default now()
);
create index return_items_sale_item_idx on public.return_items(sale_item_id);
create index cash_movements_session_method_date on public.cash_movements(session_id,payment_method,created_at);

create table private.idempotency_requests (
  actor_id uuid not null references public.profiles(id),
  operation text not null,
  idempotency_key uuid not null,
  payload jsonb not null,
  result_id uuid,
  created_at timestamptz not null default now(),
  primary key(actor_id,operation,idempotency_key)
);
alter table private.idempotency_requests enable row level security;
revoke all on private.idempotency_requests from public, anon, authenticated;

create unique index cash_one_open_session_per_user
  on public.cash_sessions(opened_by) where closed_at is null;

-- Sales and ledger rows may be changed only by narrow RPCs; snapshots never change.
create or replace function private.protect_sale_history()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  if tg_op = 'DELETE' then raise exception 'Sales history cannot be deleted'; end if;
  if current_setting('app.rpc_operation',true) is distinct from 'rpc_cancel_sale' and current_setting('app.rpc_operation',true) is distinct from 'rpc_process_return' then
    raise exception 'Sales may be changed only through an authorized operation';
  end if;
  if (new.id,new.receipt_number,new.cashier_id,new.subtotal,new.discount,new.total,new.payment_method,new.created_at)
     is distinct from
     (old.id,old.receipt_number,old.cashier_id,old.subtotal,old.discount,old.total,old.payment_method,old.created_at) then
    raise exception 'Sale snapshots are immutable';
  end if;
  return new;
end;
$$;
revoke all on function private.protect_sale_history() from public, anon, authenticated;
drop trigger if exists protect_sale_history on public.sales;
create trigger protect_sale_history before update or delete on public.sales
for each row execute function private.protect_sale_history();

create or replace function private.prevent_ledger_mutation()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  raise exception 'Ledger and audit rows are append-only';
end;
$$;
revoke all on function private.prevent_ledger_mutation() from public, anon, authenticated;
create trigger cash_movements_append_only before update or delete on public.cash_movements
for each row execute function private.prevent_ledger_mutation();
create trigger stock_movements_append_only before update or delete on public.stock_movements
for each row execute function private.prevent_ledger_mutation();
create trigger sale_items_append_only before update or delete on public.sale_items
for each row execute function private.prevent_ledger_mutation();
create trigger audit_log_append_only before update or delete on public.audit_log
for each row execute function private.prevent_ledger_mutation();
create trigger price_history_append_only before update or delete on public.price_history
for each row execute function private.prevent_ledger_mutation();
create trigger purchase_items_append_only before update or delete on public.purchase_items
for each row execute function private.prevent_ledger_mutation();
create trigger returns_append_only before update or delete on public.returns
for each row execute function private.prevent_ledger_mutation();
create trigger return_items_append_only before update or delete on public.return_items
for each row execute function private.prevent_ledger_mutation();

create or replace function private.protect_closed_cash_session()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  if tg_op = 'DELETE' then raise exception 'Cash sessions cannot be deleted'; end if;
  if old.closed_at is not null then raise exception 'Closed cash sessions are immutable'; end if;
  if current_setting('app.rpc_operation',true) is distinct from 'rpc_close_cash' then
    raise exception 'Cash sessions may be changed only through authorized operations';
  end if;
  return new;
end;
$$;
revoke all on function private.protect_closed_cash_session() from public, anon, authenticated;
create trigger protect_cash_session_update before update or delete on public.cash_sessions
for each row execute function private.protect_closed_cash_session();

-- Supabase views expose own sale lines without unit_cost; direct table SELECT is revoked below.
create or replace view public.seller_sale_items
with (security_barrier=true)
as
select i.id,i.sale_id,i.product_id,i.description,i.quantity,i.unit_price,i.discount,i.line_total
from public.sale_items i
join public.sales s on s.id=i.sale_id
where s.cashier_id=auth.uid() or public.is_owner_or_admin();

alter table public.cash_movements enable row level security;
alter table public.return_items enable row level security;
create policy "cash movements own or admin read" on public.cash_movements for select to authenticated
  using (exists(select 1 from public.cash_sessions c where c.id=session_id and (c.opened_by=auth.uid() or public.is_owner_or_admin())));
create policy "return items admin read" on public.return_items for select to authenticated
  using (public.is_owner_or_admin());

-- Revoke default Supabase table privileges first; then grant only the readable surface.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles,public.categories,public.products,public.sales,public.services,public.payment_methods,public.cash_sessions,public.cash_movements,public.seller_sale_items to authenticated;
grant select on public.sale_items,public.suppliers,public.purchase_orders,public.purchase_items,public.returns,public.return_items,public.price_history,public.product_costs,public.stock_movements,public.financial_entries,public.audit_log to authenticated;
grant update(display_name) on public.profiles to authenticated;

-- Existing role-aware RLS policies remain the row-level boundary. Sellers cannot select
-- product_costs, sale_items base rows, purchases, finance, price history, or audit rows.
commit;
