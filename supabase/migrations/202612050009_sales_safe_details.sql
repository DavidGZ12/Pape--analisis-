-- Safe, seller-scoped sale line details for the return/cancellation interface.
-- Does not change rpc_process_return authorization or the sale_items table policy.
begin;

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
  select p.role into v_role from public.profiles p where p.id = v_actor;
  if v_actor is null or v_role is null then
    raise exception 'Authenticated profile is required';
  end if;
  if not exists (
    select 1 from public.sales s
    where s.id = p_sale_id and (s.cashier_id = v_actor or v_role in ('owner','admin'))
  ) then
    raise exception 'Sale not found or not authorized';
  end if;

  return query
  select i.id,
         i.product_id,
         coalesce(p.name, 'Servicio'),
         coalesce(p.sku, 'SERVICIO'),
         i.quantity::numeric(14,3),
         coalesce(sum(r.quantity),0)::numeric(14,3),
         (i.quantity - coalesce(sum(r.quantity),0))::numeric(14,3),
         i.unit_price::numeric(14,4),
         i.line_total::numeric(14,2)
  from public.sale_items i
  join public.sales s on s.id = i.sale_id
  left join public.products p on p.id = i.product_id
  left join public.return_items r on r.sale_item_id = i.id
  where i.sale_id = p_sale_id
    and (s.cashier_id = v_actor or v_role in ('owner','admin'))
  group by i.id, p.name, p.sku
  order by i.id;
end;
$$;

revoke all on function public.rpc_sale_items_for_current_user(uuid) from public, anon;
grant execute on function public.rpc_sale_items_for_current_user(uuid) to authenticated;

commit;
