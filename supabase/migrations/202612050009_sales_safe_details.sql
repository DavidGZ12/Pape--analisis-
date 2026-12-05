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


-- Keep the supplier package and its conversion in purchase history.
create table if not exists public.purchase_item_packaging (
  purchase_item_id uuid primary key references public.purchase_items(id),
  purchase_unit text not null check (length(trim(purchase_unit)) between 1 and 32),
  package_quantity numeric(14,3) not null check (package_quantity > 0 and package_quantity <= 99999999999.999),
  units_per_purchase numeric(14,3) not null check (units_per_purchase > 0 and units_per_purchase <= 99999999999.999),
  package_cost numeric(14,2) not null check (package_cost >= 0 and package_cost <= 999999999999.99),
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
alter table public.purchase_item_packaging enable row level security;
create policy "purchase packaging admin read" on public.purchase_item_packaging
  for select to authenticated using (public.is_owner_or_admin());
revoke all on public.purchase_item_packaging from public, anon, authenticated;
grant select on public.purchase_item_packaging to authenticated;

create or replace function public.rpc_receive_purchase_packages(
  p_supplier_id uuid, p_items jsonb, p_payment_method text, p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
  v_existing uuid;
  v_purchase uuid;
  v_line record;
  v_package_quantity numeric;
  v_units numeric;
  v_package_cost numeric;
  v_quantity numeric;
  v_unit_cost numeric;
  v_lines jsonb := '[]'::jsonb;
  v_item_id uuid;
begin
  select p.role into v_role from public.profiles p where p.id = v_actor;
  if v_actor is null or v_role not in ('owner','admin') then
    raise exception 'Only an owner or administrator may receive purchases';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'Purchase must contain 1 to 100 package lines';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e(value)
    where jsonb_typeof(value) <> 'object'
      or not (value ? 'product_id') or not (value ? 'purchase_unit')
      or not (value ? 'package_quantity') or not (value ? 'units_per_purchase')
      or not (value ? 'package_cost')
  ) then
    raise exception 'Invalid purchase package line';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e(value)
    group by value->>'product_id' having count(*) > 1
  ) then
    raise exception 'Each product must appear once per package purchase';
  end if;

  v_existing := private.claim_idempotency(
    'rpc_receive_purchase_packages', p_idempotency_key,
    jsonb_build_object('supplier_id',p_supplier_id,'items',p_items,'payment_method',p_payment_method)
  );
  if v_existing is not null then return v_existing; end if;

  for v_line in select value from jsonb_array_elements(p_items) e(value)
  loop
    if length(trim(coalesce(v_line.value->>'purchase_unit',''))) not between 1 and 32 then
      raise exception 'Purchase unit must contain 1 to 32 characters';
    end if;
    v_package_quantity := (v_line.value->>'package_quantity')::numeric;
    v_units := (v_line.value->>'units_per_purchase')::numeric;
    v_package_cost := (v_line.value->>'package_cost')::numeric;
    if v_package_quantity is null or v_package_quantity <= 0 or v_package_quantity > 99999999999.999
       or scale(v_package_quantity) > 3
       or v_units is null or v_units <= 0 or v_units > 99999999999.999 or scale(v_units) > 3
       or v_package_cost is null or v_package_cost < 0 or v_package_cost > 999999999999.99
       or scale(v_package_cost) > 2 then
      raise exception 'Purchase package quantity, equivalence or cost is outside supported limits';
    end if;
    v_quantity := v_package_quantity * v_units;
    v_unit_cost := round(v_package_cost / v_units, 4);
    if v_quantity <= 0 or v_quantity > 99999999999.999 or scale(v_quantity) > 3
       or v_unit_cost > 9999999999.9999 then
      raise exception 'Purchase package conversion is outside supported limits';
    end if;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'product_id',(v_line.value->>'product_id')::uuid,
      'quantity',v_quantity,
      'unit_cost',v_unit_cost
    ));
  end loop;

  v_purchase := public.rpc_receive_purchase(
    p_supplier_id, v_lines, p_payment_method, p_idempotency_key
  );
  for v_line in select value from jsonb_array_elements(p_items) e(value)
  loop
    select pi.id into v_item_id
    from public.purchase_items pi
    where pi.purchase_id = v_purchase
      and pi.product_id = (v_line.value->>'product_id')::uuid
    for update;
    if v_item_id is null then raise exception 'Purchase item was not created'; end if;
    insert into public.purchase_item_packaging(
      purchase_item_id,purchase_unit,package_quantity,units_per_purchase,package_cost,recorded_by
    ) values (
      v_item_id,trim(v_line.value->>'purchase_unit'),
      (v_line.value->>'package_quantity')::numeric,
      (v_line.value->>'units_per_purchase')::numeric,
      (v_line.value->>'package_cost')::numeric,v_actor
    );
    v_item_id := null;
  end loop;
  perform private.finish_idempotency('rpc_receive_purchase_packages',p_idempotency_key,v_purchase);
  perform private.audit('purchase_packaging_recorded','purchase_orders',v_purchase,null,
    jsonb_build_object('items',p_items));
  return v_purchase;
end;
$$;

revoke all on function public.rpc_receive_purchase_packages(uuid,jsonb,text,uuid) from public, anon;
grant execute on function public.rpc_receive_purchase_packages(uuid,jsonb,text,uuid) to authenticated;

commit;
