-- Security correction: protect cost data, role ownership, and historical records.
-- Safe for pre-production. Do not edit prior migrations.

-- Cost/margin is separated from the seller-readable catalog. The sales line retains
-- unit_cost as an immutable snapshot, but sellers have no row policy for sale_items.
create table public.product_costs (
  product_id uuid primary key references public.products(id) on delete cascade,
  average_cost numeric(14,4) not null default 0 check (average_cost >= 0 and average_cost <= 9999999999.9999),
  updated_at timestamptz not null default now()
);
-- Copy historical cost data before dropping the legacy column.
do $migration$
begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='products' and column_name='cost') then
    insert into public.product_costs(product_id, average_cost)
      select id, cost from public.products
      on conflict (product_id) do update set average_cost=excluded.average_cost;
  end if;
end;
$migration$;

alter table public.product_costs enable row level security;
create policy "product costs admin only" on public.product_costs for all to authenticated
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());

alter table public.products drop column if exists cost;

-- A role change to owner may only be performed by an existing owner.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor_role public.app_role;
  jwt_role text := current_setting('request.jwt.claim.role', true);
begin
  if tg_op = 'INSERT' then
    if new.role = 'seller' then return new; end if;
    if jwt_role = 'service_role' and new.role = 'owner'
       and not exists (select 1 from public.profiles where role='owner') then
      return new;
    end if;
    select role into actor_role from public.profiles where id=auth.uid();
    if actor_role is distinct from 'owner' then raise exception 'Only an owner may create a privileged profile'; end if;
    return new;
  end if;
  if new.role is distinct from old.role then
    if jwt_role = 'service_role' and new.role = 'owner'
       and not exists (select 1 from public.profiles where role='owner' and id is distinct from new.id) then
      return new;
    end if;
    select role into actor_role from public.profiles where id=auth.uid();
    if actor_role is distinct from 'owner' then raise exception 'Only an owner may change profile roles'; end if;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_profile_role() from public, anon, authenticated;
create or replace function public.bootstrap_first_owner(target_user uuid)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  existing_owner uuid;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'Only the Supabase service role may bootstrap the first owner';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('papeleria-leon-bauer:first-owner',0));
  select id into existing_owner from public.profiles where role='owner' limit 1;
  if existing_owner is not null then raise exception 'An owner is already configured'; end if;
  if not exists (select 1 from auth.users where id=target_user) then raise exception 'Target auth user does not exist'; end if;
  update public.profiles set role='owner',display_name=coalesce(nullif(display_name,''),'Owner') where id=target_user;
  if not found then insert into public.profiles(id,display_name,role) values(target_user,'Owner','owner'); end if;
end;
$$;

revoke all on function public.bootstrap_first_owner(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_first_owner(uuid) to service_role;

create trigger protect_profile_role_before_write
  before insert or update of role on public.profiles
  for each row execute function public.protect_profile_role();

-- A seller can read own sale headers but cannot read line snapshots containing
-- historical unit costs. No client may directly insert/update/delete sale history.
drop policy if exists "sales manage admin" on public.sales;
drop policy if exists "sale items manage admin" on public.sale_items;
drop policy if exists "sale items read own or admin" on public.sale_items;
create policy "sale items admin read" on public.sale_items for select to authenticated using (public.is_owner_or_admin());

-- Helper functions are intentionally callable only by logged-in users; never by anon.
revoke all on function public.current_app_role() from public, anon;
revoke all on function public.is_owner_or_admin() from public, anon;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_owner_or_admin() to authenticated;

-- Default PostgreSQL function execute is public. New privileged RPCs must revoke
-- PUBLIC/anon execute in their own migration and grant only authenticated roles.
