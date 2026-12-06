-- Phase 5.3.2.1: require active business accounts even for existing JWTs.
begin;

create or replace function public.is_active_business_account()
returns boolean language sql stable security definer
set search_path=public,pg_temp as $$
 select coalesce(public.current_app_role() in ('owner','admin','seller'),false)
$$;
revoke all on function public.is_active_business_account() from public,anon;
grant execute on function public.is_active_business_account() to authenticated;

create policy "active business account required" on public.profiles
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.categories
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.suppliers
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.products
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.sales
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.sale_items
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.stock_movements
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.financial_entries
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.cash_sessions
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.purchase_orders
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.purchase_items
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.services
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.returns
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.payment_methods
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.price_history
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.audit_log
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.product_costs
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.cash_movements
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.return_items
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.supplier_product_prices
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.purchase_item_packaging
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.financial_categories
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.financial_entry_corrections
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.service_cost_settings
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());
create policy "active business account required" on public.service_cost_history
 as restrictive for all to authenticated
 using (public.is_active_business_account()) with check (public.is_active_business_account());

-- This cost-free view deliberately bypasses sale_items' administrative RLS;
-- enforce active identity explicitly while retaining its original ownership scope.
create or replace view public.seller_sale_items with (security_barrier=true) as
select i.id,i.sale_id,i.product_id,i.description,i.quantity,i.unit_price,i.discount,i.line_total
from public.sale_items i join public.sales s on s.id=i.sale_id
where public.is_active_business_account() and (s.cashier_id=auth.uid() or public.is_owner_or_admin());

create or replace function private.claim_idempotency(p_operation text,p_key uuid,p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_result uuid;
  v_payload jsonb;
  v_actor uuid := auth.uid();
begin
  if v_actor is null or p_key is null then raise exception 'Authenticated actor and idempotency key are required'; end if;
  if public.current_app_role() is null or public.current_app_role() not in ('owner','admin','seller') then
    raise exception 'Active commercial account required' using errcode='42501';
  end if;
  insert into private.idempotency_requests(actor_id,operation,idempotency_key,payload)
  values(v_actor,p_operation,p_key,p_payload)
  on conflict(actor_id,operation,idempotency_key) do nothing
  returning result_id into v_result;
  if found then return null; end if;
  select payload,result_id into v_payload,v_result from private.idempotency_requests
    where actor_id=v_actor and operation=p_operation and idempotency_key=p_key;
  if v_payload is distinct from p_payload then raise exception 'Idempotency key was reused with a different request'; end if;
  if v_result is null then raise exception 'Matching operation is still in progress'; end if;
  return v_result;
end;
$$;
revoke all on function private.claim_idempotency(text,uuid,jsonb) from public, anon, authenticated;


create or replace function public.rpc_sale_items_for_current_user(p_sale_id uuid)
returns table(
  sale_item_id uuid,
  product_id uuid,
  product_name text,
  sku text,
  sold_quantity numeric(14,3),
  returned_quantity numeric(14,3),
  available_quantity numeric(14,3),
  unit_price numeric(14,4),
  line_total numeric(14,2)
)
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
begin
  select p.role into v_role from public.profiles p where p.id=v_actor;
  if v_actor is null or v_role is null or v_role not in ('owner','admin','seller') then
    raise exception 'Active commercial account required' using errcode='42501';
  end if;
  if not exists (
    select 1 from public.sales s
    where s.id=p_sale_id and (s.cashier_id=v_actor or v_role in ('owner','admin'))
  ) then
    raise exception 'Sale not found or not authorized';
  end if;

  return query
  select i.id,
         i.product_id,
         coalesce(p.name,i.description,'Servicio'),
         coalesce(p.sku,'SERVICIO'),
         i.quantity::numeric(14,3),
         coalesce(sum(r.quantity),0)::numeric(14,3),
         (i.quantity-coalesce(sum(r.quantity),0))::numeric(14,3),
         i.unit_price::numeric(14,4),
         i.line_total::numeric(14,2)
  from public.sale_items i
  join public.sales s on s.id=i.sale_id
  left join public.products p on p.id=i.product_id
  left join public.return_items r on r.sale_item_id=i.id
  where i.sale_id=p_sale_id
    and (s.cashier_id=v_actor or v_role in ('owner','admin'))
  group by i.id,p.name,p.sku
  order by i.id;
end;
$$;
revoke all on function public.rpc_sale_items_for_current_user(uuid) from public, anon;
grant execute on function public.rpc_sale_items_for_current_user(uuid) to authenticated;


commit;
