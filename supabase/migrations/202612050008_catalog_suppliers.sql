-- Phase 5.3.1: supplier administration, supplier price history, and product display metadata.
-- Applied after 202612050007_auth_claim_compat.sql; never edit an applied migration.
begin;

alter table public.products add column if not exists is_favorite boolean not null default false;

create table if not exists public.supplier_product_prices (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id),
  product_id uuid not null references public.products(id),
  purchase_unit text not null check (length(trim(purchase_unit)) between 1 and 32),
  units_per_purchase numeric(14,3) not null check (units_per_purchase > 0 and units_per_purchase <= 99999999999.999),
  package_cost numeric(14,2) not null check (package_cost >= 0 and package_cost <= 999999999999.99),
  base_unit_cost numeric(14,4) not null check (base_unit_cost >= 0 and base_unit_cost <= 9999999999.9999),
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists supplier_product_prices_history_idx
  on public.supplier_product_prices(supplier_id,product_id,created_at desc);
alter table public.supplier_product_prices enable row level security;
create policy "supplier price history admin read" on public.supplier_product_prices
  for select to authenticated using (public.is_owner_or_admin());
revoke all on public.supplier_product_prices from public,anon,authenticated;
grant select on public.supplier_product_prices to authenticated;

create or replace function public.rpc_save_supplier(
  p_supplier_id uuid,p_name text,p_phone text,p_email text,p_notes text,p_idempotency_key uuid
) returns uuid
language plpgsql security definer
set search_path=public,private,pg_temp
as $$
declare
  v_actor uuid:=auth.uid(); v_role public.app_role; v_existing uuid; v_id uuid; v_before jsonb;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only an owner or administrator may manage suppliers'; end if;
  if length(trim(coalesce(p_name,''))) not between 1 and 160
     or length(coalesce(p_phone,''))>40 or length(coalesce(p_email,''))>254
     or length(coalesce(p_notes,''))>1000
     or (nullif(trim(p_email),'') is not null and trim(p_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
    raise exception 'Invalid supplier details';
  end if;
  v_existing:=private.claim_idempotency('rpc_save_supplier',p_idempotency_key,
    jsonb_build_object('supplier_id',p_supplier_id,'name',trim(p_name),'phone',nullif(trim(p_phone),''),'email',nullif(trim(p_email),''),'notes',nullif(trim(p_notes),'')));
  if v_existing is not null then return v_existing; end if;
  if p_supplier_id is null then
    insert into public.suppliers(name,phone,email,notes)
      values(trim(p_name),nullif(trim(p_phone),''),nullif(trim(p_email),''),nullif(trim(p_notes),'')) returning id into v_id;
    perform private.audit('supplier_created','suppliers',v_id,null,jsonb_build_object('name',trim(p_name)));
  else
    select to_jsonb(s) into v_before from public.suppliers s where id=p_supplier_id for update;
    if v_before is null then raise exception 'Supplier not found'; end if;
    update public.suppliers set name=trim(p_name),phone=nullif(trim(p_phone),''),email=nullif(trim(p_email),''),notes=nullif(trim(p_notes),'') where id=p_supplier_id;
    v_id:=p_supplier_id;
    perform private.audit('supplier_updated','suppliers',v_id,v_before,jsonb_build_object('name',trim(p_name)));
  end if;
  perform private.finish_idempotency('rpc_save_supplier',p_idempotency_key,v_id);
  return v_id;
end;
$$;

create or replace function public.rpc_record_supplier_price(
  p_supplier_id uuid,p_product_id uuid,p_purchase_unit text,p_units_per_purchase numeric,p_package_cost numeric,p_idempotency_key uuid
) returns uuid
language plpgsql security definer
set search_path=public,private,pg_temp
as $$
declare
  v_actor uuid:=auth.uid(); v_role public.app_role; v_existing uuid; v_id uuid; v_unit_cost numeric;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only an owner or administrator may record supplier prices'; end if;
  if length(trim(coalesce(p_purchase_unit,''))) not between 1 and 32
     or p_units_per_purchase is null or p_units_per_purchase<=0 or p_units_per_purchase>99999999999.999 or scale(p_units_per_purchase)>3
     or p_package_cost is null or p_package_cost<0 or p_package_cost>999999999999.99 or scale(p_package_cost)>2 then
    raise exception 'Invalid supplier price';
  end if;
  if not exists(select 1 from public.suppliers where id=p_supplier_id)
     or not exists(select 1 from public.products where id=p_product_id) then raise exception 'Supplier or product not found'; end if;
  v_unit_cost:=round(p_package_cost/p_units_per_purchase,4);
  if v_unit_cost>9999999999.9999 then raise exception 'Unit cost exceeds supported range'; end if;
  v_existing:=private.claim_idempotency('rpc_record_supplier_price',p_idempotency_key,
    jsonb_build_object('supplier_id',p_supplier_id,'product_id',p_product_id,'purchase_unit',trim(p_purchase_unit),'units_per_purchase',p_units_per_purchase,'package_cost',p_package_cost));
  if v_existing is not null then return v_existing; end if;
  insert into public.supplier_product_prices(supplier_id,product_id,purchase_unit,units_per_purchase,package_cost,base_unit_cost,recorded_by)
    values(p_supplier_id,p_product_id,trim(p_purchase_unit),p_units_per_purchase,p_package_cost,v_unit_cost,v_actor) returning id into v_id;
  perform private.finish_idempotency('rpc_record_supplier_price',p_idempotency_key,v_id);
  perform private.audit('supplier_price_recorded','supplier_product_prices',v_id,null,jsonb_build_object('supplier_id',p_supplier_id,'product_id',p_product_id,'base_unit_cost',v_unit_cost));
  return v_id;
end;
$$;

create or replace function public.rpc_update_product_display(
  p_product_id uuid,p_image_url text,p_is_favorite boolean,p_idempotency_key uuid
) returns uuid
language plpgsql security definer
set search_path=public,private,pg_temp
as $$
declare
  v_actor uuid:=auth.uid(); v_role public.app_role; v_existing uuid; v_before jsonb;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only an owner or administrator may edit product display'; end if;
  if p_is_favorite is null or length(coalesce(p_image_url,''))>2048
     or (nullif(trim(p_image_url),'') is not null and trim(p_image_url) !~* '^https://') then raise exception 'Invalid product image URL or favorite flag'; end if;
  v_existing:=private.claim_idempotency('rpc_update_product_display',p_idempotency_key,
    jsonb_build_object('product_id',p_product_id,'image_url',nullif(trim(p_image_url),''),'is_favorite',p_is_favorite));
  if v_existing is not null then return v_existing; end if;
  select jsonb_build_object('image_url',image_url,'is_favorite',is_favorite) into v_before
    from public.products where id=p_product_id for update;
  if v_before is null then raise exception 'Product not found'; end if;
  update public.products set image_url=nullif(trim(p_image_url),''),is_favorite=p_is_favorite,updated_at=now() where id=p_product_id;
  perform private.finish_idempotency('rpc_update_product_display',p_idempotency_key,p_product_id);
  perform private.audit('product_display_updated','products',p_product_id,v_before,jsonb_build_object('image_url',nullif(trim(p_image_url),''),'is_favorite',p_is_favorite));
  return p_product_id;
end;
$$;

revoke all on function public.rpc_save_supplier(uuid,text,text,text,text,uuid) from public,anon;
revoke all on function public.rpc_record_supplier_price(uuid,uuid,text,numeric,numeric,uuid) from public,anon;
revoke all on function public.rpc_update_product_display(uuid,text,boolean,uuid) from public,anon;
grant execute on function public.rpc_save_supplier(uuid,text,text,text,text,uuid) to authenticated;
grant execute on function public.rpc_record_supplier_price(uuid,uuid,text,numeric,numeric,uuid) to authenticated;
grant execute on function public.rpc_update_product_display(uuid,text,boolean,uuid) to authenticated;

commit;
