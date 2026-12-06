-- Services sold by the store without changing product inventory.
begin;

-- public.services already exists from the base role-based schema. Extend it without
-- replacing existing catalog rows or changing the previously applied migration.
alter table public.services
  add column if not exists created_by uuid references public.profiles(id),
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.services enable row level security;
drop policy if exists "services read authenticated" on public.services;
drop policy if exists "services manage admin" on public.services;
create policy "active services visible to authenticated" on public.services
  for select to authenticated using (is_active or public.is_owner_or_admin());
revoke all on public.services from public, anon, authenticated;
grant select on public.services to authenticated;

create or replace function public.rpc_save_service(
  p_id uuid, p_sku text, p_name text, p_sale_price numeric, p_is_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
  v_id uuid;
  v_before jsonb;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin') then
    raise exception 'Only an owner or administrator may manage services';
  end if;
  if p_sku is null or p_sku !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$'
     or p_name is null or length(trim(p_name)) not between 1 and 120
     or p_sale_price is null or p_sale_price < 0 or p_sale_price > 9999999999.9999
     or scale(p_sale_price) > 4 or p_is_active is null then
    raise exception 'Service fields are invalid or outside supported limits';
  end if;
  if p_id is null then
    insert into public.services(sku,name,sale_price,is_active,created_by)
      values(upper(trim(p_sku)),trim(p_name),p_sale_price,p_is_active,v_actor)
      returning id into v_id;
  else
    select to_jsonb(s) into v_before from public.services s where id=p_id for update;
    if v_before is null then raise exception 'Service not found'; end if;
    update public.services set sku=upper(trim(p_sku)),name=trim(p_name),
      sale_price=p_sale_price,is_active=p_is_active,updated_at=clock_timestamp()
      where id=p_id returning id into v_id;
  end if;
  perform private.audit('service_saved','services',v_id,v_before,
    jsonb_build_object('sku',upper(trim(p_sku)),'name',trim(p_name),'sale_price',p_sale_price,'is_active',p_is_active));
  return v_id;
end;
$$;

create or replace function public.rpc_create_service_sale(
  p_items jsonb, p_payment_method text, p_idempotency_key uuid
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
  v_session uuid;
  v_sale uuid;
  v_line record;
  v_name text;
  v_price numeric(14,4);
  v_total numeric(14,2) := 0;
  v_line_total numeric(14,2);
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin','seller') then raise exception 'Not authorized'; end if;
  if p_payment_method is null or p_payment_method not in ('cash','card','transfer') then
    raise exception 'Unsupported payment method';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'Service sale must contain 1 to 100 lines';
  end if;
  if exists(select 1 from jsonb_array_elements(p_items) e(value)
    where jsonb_typeof(value)<>'object' or not (value ? 'service_id') or not (value ? 'quantity')) then
    raise exception 'Invalid service sale line';
  end if;
  if exists(select 1 from jsonb_array_elements(p_items) e(value)
    group by value->>'service_id' having count(*)>1) then
    raise exception 'Each service may appear once per sale';
  end if;
  v_existing:=private.claim_idempotency('rpc_create_service_sale',p_idempotency_key,
    jsonb_build_object('items',p_items,'payment_method',p_payment_method));
  if v_existing is not null then return v_existing; end if;
  select id into v_session from public.cash_sessions
    where opened_by=v_actor and closed_at is null for update;
  if v_session is null then raise exception 'Open a cash session before selling'; end if;

  for v_line in select (value->>'service_id')::uuid service_id,
      (value->>'quantity')::numeric quantity
    from jsonb_array_elements(p_items) e(value)
    order by (value->>'service_id')::uuid
  loop
    if v_line.quantity is null or v_line.quantity<=0 or v_line.quantity>99999999999.999
       or scale(v_line.quantity)>3 then raise exception 'Invalid service quantity'; end if;
    select name,sale_price into v_name,v_price from public.services
      where id=v_line.service_id and is_active for update;
    if not found then raise exception 'Service is missing or inactive'; end if;
    v_line_total:=round(v_price*v_line.quantity,2);
    if v_line_total>999999999999.99 then raise exception 'Service line exceeds monetary limit'; end if;
    v_total:=v_total+v_line_total;
    if v_total>999999999999.99 then raise exception 'Service sale exceeds monetary limit'; end if;
  end loop;

  insert into public.sales(cashier_id,status,subtotal,discount,total,payment_method)
    values(v_actor,'completed',v_total,0,v_total,p_payment_method) returning id into v_sale;
  for v_line in select (value->>'service_id')::uuid service_id,
      (value->>'quantity')::numeric quantity
    from jsonb_array_elements(p_items) e(value)
    order by (value->>'service_id')::uuid
  loop
    select name,sale_price into v_name,v_price from public.services
      where id=v_line.service_id and is_active for update;
    v_line_total:=round(v_price*v_line.quantity,2);
    insert into public.sale_items(sale_id,product_id,description,quantity,unit_price,unit_cost,discount,line_total)
      values(v_sale,null,v_name,v_line.quantity,v_price,0,0,v_line_total);
  end loop;
  if p_payment_method='cash' then
    insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
      values(v_session,'sale','inflow','cash',v_total,v_sale,p_idempotency_key,v_actor);
  end if;
  perform private.finish_idempotency('rpc_create_service_sale',p_idempotency_key,v_sale);
  perform private.audit('service_sale_created','sales',v_sale,null,
    jsonb_build_object('total',v_total,'payment_method',p_payment_method,'cash_session_id',v_session,'items',p_items));
  return v_sale;
end;
$$;

revoke all on function public.rpc_save_service(uuid,text,text,numeric,boolean) from public, anon;
revoke all on function public.rpc_create_service_sale(jsonb,text,uuid) from public, anon;
grant execute on function public.rpc_save_service(uuid,text,text,numeric,boolean) to authenticated;
grant execute on function public.rpc_create_service_sale(jsonb,text,uuid) to authenticated;
commit;
