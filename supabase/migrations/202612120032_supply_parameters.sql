begin;
create table public.supply_parameter_history(
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  supplier_id uuid not null references public.suppliers(id),
  lead_days integer not null check(lead_days between 1 and 365),
  safety_units numeric(14,3) not null check(safety_units>=0),
  reason text not null check(length(btrim(reason)) between 1 and 200),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default clock_timestamp()
);
create index supply_parameter_product_supplier_history on public.supply_parameter_history(product_id,supplier_id,recorded_at desc,id desc);
alter table public.supply_parameter_history enable row level security;
revoke all on public.supply_parameter_history from public,anon,authenticated;
grant select on public.supply_parameter_history to authenticated;
create policy supply_parameter_admin_read on public.supply_parameter_history for select to authenticated
using (public.is_active_business_account() and public.is_owner_or_admin());

create function public.rpc_save_supply_parameters(
  p_product uuid,p_supplier uuid,p_lead integer,p_safety numeric,p_reason text,p_key uuid
) returns uuid language plpgsql security definer set search_path=pg_catalog,public,private,pg_temp as $$
declare v_id uuid;
begin
  if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
    raise exception 'Administrative supply settings only' using errcode='42501';
  end if;
  if p_product is null or p_supplier is null or p_key is null
     or p_lead is null or p_lead not between 1 and 365
     or p_safety is null or not(p_safety between 0 and 99999999999.999) or scale(p_safety)>3
     or p_reason is null or length(btrim(p_reason)) not between 1 and 200 then
    raise exception 'Invalid supply settings' using errcode='22023';
  end if;
  v_id:=private.claim_idempotency('rpc_save_supply_parameters',p_key,jsonb_build_object(
    'product',p_product,'supplier',p_supplier,'lead_days',p_lead,'safety_units',p_safety,'reason',btrim(p_reason)));
  if v_id is not null then return v_id; end if;
  insert into public.supply_parameter_history(product_id,supplier_id,lead_days,safety_units,reason,recorded_by)
  values(p_product,p_supplier,p_lead,p_safety,btrim(p_reason),auth.uid()) returning id into v_id;
  perform private.finish_idempotency('rpc_save_supply_parameters',p_key,v_id);
  return v_id;
end;
$$;
revoke all on function public.rpc_save_supply_parameters(uuid,uuid,integer,numeric,text,uuid) from public,anon;
grant execute on function public.rpc_save_supply_parameters(uuid,uuid,integer,numeric,text,uuid) to authenticated;
commit;
