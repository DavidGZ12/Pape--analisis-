-- Phase 5.3.2: finance ledgers, service cost snapshots and partial service returns.
-- Additive migration: existing sales/cash snapshots remain immutable.
begin;

alter table public.cash_movements drop constraint if exists cash_movements_kind_check;
alter table public.cash_movements add constraint cash_movements_kind_check check(kind in ('sale','expense','purchase','investment','income','capital','withdrawal','refund'));

alter table public.financial_entries
  add column if not exists occurred_on date not null default (now() at time zone 'America/Mexico_City')::date,
  add column if not exists reference text,
  add column if not exists receipt_url text,
  add column if not exists cash_session_id uuid references public.cash_sessions(id);

create table if not exists public.financial_categories (
  id uuid primary key default gen_random_uuid(),
  kind public.financial_entry_kind not null,
  name text not null check (length(trim(name)) between 1 and 80),
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(kind,name)
);
alter table public.financial_categories enable row level security;
drop policy if exists "finance categories admin read" on public.financial_categories;
create policy "finance categories admin read" on public.financial_categories
  for select to authenticated using (public.is_owner_or_admin());
revoke all on public.financial_categories from public,anon,authenticated;
grant select on public.financial_categories to authenticated;

insert into public.financial_categories(kind,name)
select v.kind::public.financial_entry_kind,v.name
from (values
 ('operating_expense','Comida relacionada con la operación'),
 ('operating_expense','Electricidad'),('operating_expense','Agua'),
 ('operating_expense','Internet'),('operating_expense','Renta'),
 ('operating_expense','Transporte'),('operating_expense','Refacciones'),
 ('operating_expense','Mantenimiento'),('operating_expense','Limpieza'),
 ('operating_expense','Publicidad'),('operating_expense','Otros'),
 ('other_income','Otros ingresos'),('equipment_investment','Impresoras'),
 ('equipment_investment','Computadoras'),('equipment_investment','Mobiliario'),
 ('equipment_investment','Maquinaria'),('equipment_investment','Herramientas'),
 ('equipment_investment','Equipamiento general'),('capital_contribution','Aportación del propietario'),
 ('owner_withdrawal','Retiro personal')
) as v(kind,name)
on conflict(kind,name) do nothing;

create table if not exists public.financial_entry_corrections (
  id uuid primary key default gen_random_uuid(),
  original_entry_id uuid not null references public.financial_entries(id),
  corrected_amount numeric(14,2) not null check(corrected_amount>0 and corrected_amount<=999999999999.99),
  corrected_category text not null,
  corrected_description text not null,
  corrected_on date not null,
  reason text not null check (length(trim(reason)) between 3 and 240),
  corrected_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(original_entry_id)
);
create or replace view public.financial_entries_effective with (security_invoker=true) as
select e.id,e.kind,coalesce(c.corrected_category,e.category) category,
 coalesce(c.corrected_description,e.description) description,
 coalesce(c.corrected_amount,e.amount) amount,e.payment_method,
 e.receipt_url,e.related_sale_id,e.created_by,e.created_at,
 coalesce(c.corrected_on,e.occurred_on) occurred_on,e.reference,e.cash_session_id,
 c.reason correction_reason,c.corrected_by
from public.financial_entries e left join public.financial_entry_corrections c on c.original_entry_id=e.id;
grant select on public.financial_entries_effective to authenticated;

alter table public.financial_entry_corrections enable row level security;
drop policy if exists "financial corrections admin read" on public.financial_entry_corrections;
create policy "financial corrections admin read" on public.financial_entry_corrections
 for select to authenticated using (public.is_owner_or_admin());
revoke all on public.financial_entry_corrections from public,anon,authenticated;
grant select on public.financial_entry_corrections to authenticated;

alter table public.sale_items add column if not exists service_cost_known boolean not null default false;
alter table public.sales add column if not exists cash_session_id uuid references public.cash_sessions(id);
create index if not exists sales_cash_session_idx on public.sales(cash_session_id);
create or replace function private.attach_open_cash_session()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$$
begin
 if new.cash_session_id is null then
  select id into new.cash_session_id from public.cash_sessions where opened_by=new.cashier_id and closed_at is null for update;
 end if;
 if new.cash_session_id is null then raise exception 'Open a cash session before recording a sale'; end if;
 return new;
end; $$;
revoke all on function private.attach_open_cash_session() from public,anon,authenticated;
drop trigger if exists sales_attach_cash_session on public.sales;
create trigger sales_attach_cash_session before insert on public.sales
for each row execute function private.attach_open_cash_session();
create table if not exists public.service_cost_settings (
 service_id uuid primary key references public.services(id),
 unit_cost numeric(14,4) not null check(unit_cost>=0 and unit_cost<=9999999999.9999),
 notes text not null default '' check(length(notes)<=240),
 updated_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now()
);
create table if not exists public.service_cost_history (
 id uuid primary key default gen_random_uuid(),
 service_id uuid not null references public.services(id),
 old_cost numeric(14,4),
 new_cost numeric(14,4),
 notes text not null default '',
 changed_by uuid not null references public.profiles(id),
 changed_at timestamptz not null default now()
);
alter table public.service_cost_settings enable row level security;
alter table public.service_cost_history enable row level security;
drop policy if exists "service costs admin read" on public.service_cost_settings;
drop policy if exists "service cost history admin read" on public.service_cost_history;
create policy "service costs admin read" on public.service_cost_settings
 for select to authenticated using(public.is_owner_or_admin());
create policy "service cost history admin read" on public.service_cost_history
 for select to authenticated using(public.is_owner_or_admin());
revoke all on public.service_cost_settings,public.service_cost_history from public,anon,authenticated;
grant select on public.service_cost_settings,public.service_cost_history to authenticated;

create or replace function public.rpc_save_financial_category(
 p_kind public.financial_entry_kind,p_name text,p_idempotency_key uuid
) returns uuid language plpgsql security definer
set search_path=public,private,pg_temp as $$$
declare v_actor uuid:=auth.uid();v_role public.app_role;v_id uuid;v_existing uuid;
begin
 select role into v_role from public.profiles where id=v_actor;
 if v_role not in ('owner','admin') then raise exception 'Only administration may manage categories'; end if;
 if p_name is null or length(trim(p_name)) not between 1 and 80 then raise exception 'Category name is invalid'; end if;
 v_existing:=private.claim_idempotency('rpc_save_financial_category',p_idempotency_key,jsonb_build_object('kind',p_kind,'name',trim(p_name)));
 if v_existing is not null then return v_existing; end if;
 insert into public.financial_categories(kind,name,created_by) values(p_kind,trim(p_name),v_actor)
 on conflict(kind,name) do update set is_active=true returning id into v_id;
 perform private.finish_idempotency('rpc_save_financial_category',p_idempotency_key,v_id);
 perform private.audit('financial_category_saved','financial_categories',v_id,null,jsonb_build_object('kind',p_kind,'name',trim(p_name)));
 return v_id;
end; $$;

create or replace function public.rpc_record_financial_entry_v2(
 p_kind public.financial_entry_kind,p_category text,p_description text,p_amount numeric,
 p_payment_method text,p_occurred_on date,p_reference text,p_receipt_url text,p_idempotency_key uuid
) returns uuid language plpgsql security definer
set search_path=public,private,pg_temp as $$$
declare v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_entry uuid;v_session uuid;v_flow text;v_cash_kind text;
begin
 select role into v_role from public.profiles where id=v_actor;
 if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only administration may record financial entries'; end if;
 if p_amount is null or p_amount<=0 or p_amount>999999999999.99 or scale(p_amount)>2 then raise exception 'Invalid financial amount'; end if;
 if p_payment_method not in ('cash','card','transfer') then raise exception 'Unsupported payment method'; end if;
 if p_occurred_on is null or p_occurred_on>(now() at time zone 'America/Mexico_City')::date then raise exception 'Operation date is invalid'; end if;
 if length(trim(coalesce(p_category,''))) not between 1 and 80 or length(trim(coalesce(p_description,''))) not between 1 and 240
    or length(coalesce(p_reference,''))>120 or length(coalesce(p_receipt_url,''))>2048 then raise exception 'Financial details are invalid'; end if;
 if p_receipt_url is not null and p_receipt_url<>'' and p_receipt_url !~ '^https://[^[:space:]]+$' then raise exception 'Receipt must use HTTPS'; end if;
 if not exists(select 1 from public.financial_categories c where c.kind=p_kind and c.name=trim(p_category) and c.is_active) then
   insert into public.financial_categories(kind,name,created_by) values(p_kind,trim(p_category),v_actor) on conflict(kind,name) do update set is_active=true;
 end if;
 v_existing:=private.claim_idempotency('rpc_record_financial_entry_v2',p_idempotency_key,
 jsonb_build_object('kind',p_kind,'category',trim(p_category),'description',trim(p_description),'amount',p_amount,'payment_method',p_payment_method,'occurred_on',p_occurred_on,'reference',p_reference,'receipt_url',p_receipt_url));
 if v_existing is not null then return v_existing; end if;
 if p_payment_method='cash' then
  select id into v_session from public.cash_sessions where opened_by=v_actor and closed_at is null for update;
  if v_session is null then raise exception 'Open a cash session before cash movement'; end if;
  if p_kind in ('operating_expense','equipment_investment','owner_withdrawal') and private.cash_available(v_session)<p_amount then raise exception 'Not enough cash'; end if;
 end if;
 insert into public.financial_entries(kind,category,description,amount,payment_method,created_by,idempotency_key,occurred_on,reference,receipt_url,cash_session_id)
 values(p_kind,trim(p_category),trim(p_description),p_amount,p_payment_method,v_actor,p_idempotency_key,p_occurred_on,nullif(trim(coalesce(p_reference,'')),''),nullif(trim(coalesce(p_receipt_url,'')),''),v_session) returning id into v_entry;
 if p_payment_method='cash' then
  v_flow:=case when p_kind in ('other_income','capital_contribution') then 'inflow' else 'outflow' end;
  v_cash_kind:=case p_kind when 'operating_expense' then 'expense' when 'other_income' then 'income' when 'capital_contribution' then 'capital' when 'owner_withdrawal' then 'withdrawal' when 'equipment_investment' then 'investment' else 'purchase' end;
  insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
   values(v_session,v_cash_kind,v_flow,'cash',p_amount,v_entry,p_idempotency_key,v_actor);
 end if;
 perform private.finish_idempotency('rpc_record_financial_entry_v2',p_idempotency_key,v_entry);
 perform private.audit('financial_entry_created','financial_entries',v_entry,null,jsonb_build_object('kind',p_kind,'category',p_category,'amount',p_amount,'occurred_on',p_occurred_on,'payment_method',p_payment_method));
 return v_entry;
end; $$;

-- Service costs are maintained outside the seller-readable service catalog.
drop function if exists public.rpc_save_service(uuid,text,text,numeric,boolean);
create or replace function public.rpc_save_service(
 p_id uuid,p_sku text,p_name text,p_sale_price numeric,p_is_active boolean,
 p_unit_cost numeric,p_cost_notes text,p_idempotency_key uuid
) returns uuid language plpgsql security definer
set search_path=public,private,pg_temp as $$$
declare v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_id uuid;v_old_cost numeric(14,4);v_before jsonb;
begin
 select role into v_role from public.profiles where id=v_actor;
 if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only administration may manage services'; end if;
 if p_sku is null or p_sku !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$' or p_name is null or length(trim(p_name)) not between 1 and 120
 or p_sale_price is null or p_sale_price<0 or p_sale_price>9999999999.9999 or scale(p_sale_price)>4
 or p_is_active is null or (p_unit_cost is not null and (p_unit_cost<0 or p_unit_cost>9999999999.9999 or scale(p_unit_cost)>4))
 or length(coalesce(p_cost_notes,''))>240 then raise exception 'Service data outside supported limits'; end if;
 v_existing:=private.claim_idempotency('rpc_save_service_v2',p_idempotency_key,jsonb_build_object('id',p_id,'sku',p_sku,'name',p_name,'price',p_sale_price,'active',p_is_active,'unit_cost',p_unit_cost,'notes',p_cost_notes));
 if v_existing is not null then return v_existing; end if;
 if p_id is null then
  insert into public.services(sku,name,sale_price,is_active,created_by) values(upper(trim(p_sku)),trim(p_name),p_sale_price,p_is_active,v_actor) returning id into v_id;
 else
  select to_jsonb(s) into v_before from public.services s where id=p_id for update;
  if v_before is null then raise exception 'Service not found'; end if;
  update public.services set sku=upper(trim(p_sku)),name=trim(p_name),sale_price=p_sale_price,is_active=p_is_active,updated_at=now() where id=p_id returning id into v_id;
 end if;
 select unit_cost into v_old_cost from public.service_cost_settings where service_id=v_id for update;
 if p_unit_cost is null then delete from public.service_cost_settings where service_id=v_id;
 else
  insert into public.service_cost_settings(service_id,unit_cost,notes,updated_by) values(v_id,p_unit_cost,coalesce(p_cost_notes,''),v_actor)
   on conflict(service_id) do update set unit_cost=excluded.unit_cost,notes=excluded.notes,updated_by=v_actor,updated_at=now();
  if v_old_cost is distinct from p_unit_cost then
   insert into public.service_cost_history(service_id,old_cost,new_cost,notes,changed_by) values(v_id,v_old_cost,p_unit_cost,coalesce(p_cost_notes,''),v_actor);
  end if;
 end if;
 perform private.finish_idempotency('rpc_save_service_v2',p_idempotency_key,v_id);
 perform private.audit('service_saved','services',v_id,v_before,jsonb_build_object('sku',upper(trim(p_sku)),'name',trim(p_name),'sale_price',p_sale_price,'is_active',p_is_active,'cost_defined',p_unit_cost is not null));
 return v_id;
end; $$;

create or replace function public.rpc_create_service_sale(p_items jsonb,p_payment_method text,p_idempotency_key uuid)
returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$$
declare v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_session uuid;v_sale uuid;v_line record;
 v_name text;v_price numeric(14,4);v_cost numeric(14,4);v_cost_known boolean;v_total numeric(14,2):=0;v_line_total numeric(14,2);
begin
 select role into v_role from public.profiles where id=v_actor;
 if v_actor is null or v_role not in ('owner','admin','seller') then raise exception 'Not authorized'; end if;
 if p_payment_method not in ('cash','card','transfer') or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 100 then raise exception 'Invalid service sale'; end if;
 if exists(select 1 from jsonb_array_elements(p_items) e(value) where jsonb_typeof(value)<>'object' or not(value?'service_id') or not(value?'quantity')) then raise exception 'Invalid service sale line'; end if;
 if exists(select 1 from jsonb_array_elements(p_items) e(value) group by value->>'service_id' having count(*)>1) then raise exception 'Each service may appear once'; end if;
 v_existing:=private.claim_idempotency('rpc_create_service_sale',p_idempotency_key,jsonb_build_object('items',p_items,'payment_method',p_payment_method));
 if v_existing is not null then return v_existing; end if;
 select id into v_session from public.cash_sessions where opened_by=v_actor and closed_at is null for update;
 if v_session is null then raise exception 'Open a cash session before selling'; end if;
 for v_line in select (value->>'service_id')::uuid service_id,(value->>'quantity')::numeric quantity from jsonb_array_elements(p_items) e(value) order by 1 loop
  if v_line.quantity is null or v_line.quantity<=0 or v_line.quantity>99999999999.999 or scale(v_line.quantity)>3 then raise exception 'Invalid service quantity'; end if;
  select s.name,s.sale_price,coalesce(c.unit_cost,0),c.unit_cost is not null into v_name,v_price,v_cost,v_cost_known
  from public.services s left join public.service_cost_settings c on c.service_id=s.id where s.id=v_line.service_id and s.is_active for update of s;
  if not found then raise exception 'Service missing or inactive'; end if;
  v_line_total:=round(v_price*v_line.quantity,2); v_total:=v_total+v_line_total;
  if v_total>999999999999.99 then raise exception 'Service sale exceeds limit'; end if;
 end loop;
 insert into public.sales(cashier_id,status,subtotal,discount,total,payment_method) values(v_actor,'completed',v_total,0,v_total,p_payment_method) returning id into v_sale;
 for v_line in select (value->>'service_id')::uuid service_id,(value->>'quantity')::numeric quantity from jsonb_array_elements(p_items) e(value) order by 1 loop
  select s.name,s.sale_price,coalesce(c.unit_cost,0),c.unit_cost is not null into v_name,v_price,v_cost,v_cost_known
  from public.services s left join public.service_cost_settings c on c.service_id=s.id where s.id=v_line.service_id and s.is_active for update of s;
  v_line_total:=round(v_price*v_line.quantity,2);
  insert into public.sale_items(sale_id,product_id,description,quantity,unit_price,unit_cost,discount,line_total,service_cost_known)
  values(v_sale,null,v_name,v_line.quantity,v_price,v_cost,0,v_line_total,v_cost_known);
 end loop;
 if p_payment_method='cash' and v_total>0 then insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
  values(v_session,'sale','inflow','cash',v_total,v_sale,p_idempotency_key,v_actor); end if;
 perform private.finish_idempotency('rpc_create_service_sale',p_idempotency_key,v_sale);
 perform private.audit('service_sale_created','sales',v_sale,null,jsonb_build_object('total',v_total,'payment_method',p_payment_method,'cash_session_id',v_session,'items',p_items));
 return v_sale;
end; $$;

create or replace function public.rpc_process_service_return(p_sale_id uuid,p_sale_item_id uuid,p_quantity numeric,p_reason text,p_idempotency_key uuid)
returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$$
declare v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_sale public.sales%rowtype;v_item public.sale_items%rowtype;v_return uuid;
 v_session uuid;v_prior_qty numeric(14,3);v_prior_refund numeric(14,2);v_refund numeric(14,2);
begin
 select role into v_role from public.profiles where id=v_actor;
 if v_actor is null or v_role not in ('owner','admin','seller') then raise exception 'Not authorized'; end if;
 if p_quantity is null or p_quantity<=0 or p_quantity>99999999999.999 or scale(p_quantity)>3 or length(trim(coalesce(p_reason,''))) not between 3 and 240 then raise exception 'Invalid service return'; end if;
 v_existing:=private.claim_idempotency('rpc_process_service_return',p_idempotency_key,jsonb_build_object('sale_id',p_sale_id,'sale_item_id',p_sale_item_id,'quantity',p_quantity,'reason',trim(p_reason)));
 if v_existing is not null then return v_existing; end if;
 select * into v_sale from public.sales where id=p_sale_id for update;
 if not found or (v_sale.cashier_id<>v_actor and v_role not in ('owner','admin')) then raise exception 'Sale not found or not authorized'; end if;
 if v_sale.status<>'completed' then raise exception 'Sale is not eligible for return'; end if;
 select * into v_item from public.sale_items where id=p_sale_item_id and sale_id=p_sale_id and product_id is null for update;
 if not found then raise exception 'Service sale item not found'; end if;
 select coalesce(sum(quantity),0),coalesce(sum(refund_amount),0) into v_prior_qty,v_prior_refund from public.return_items where sale_item_id=p_sale_item_id;
 if v_prior_qty+p_quantity>v_item.quantity then raise exception 'Return exceeds sold service quantity'; end if;
 if v_prior_qty+p_quantity=v_item.quantity then v_refund:=v_item.line_total-v_prior_refund;
 else v_refund:=round(v_item.line_total*p_quantity/v_item.quantity,2); end if;
 if v_sale.payment_method='cash' then
  select id into v_session from public.cash_sessions where opened_by=v_actor and closed_at is null for update;
  if v_session is null then raise exception 'Open a new cash session before cash return'; end if;
  if private.cash_available(v_session)<v_refund then raise exception 'Not enough cash for service return'; end if;
 end if;
 insert into public.returns(sale_id,processed_by,reason,amount,idempotency_key) values(p_sale_id,v_actor,trim(p_reason),v_refund,p_idempotency_key) returning id into v_return;
 insert into public.return_items(return_id,sale_item_id,quantity,refund_amount) values(v_return,p_sale_item_id,p_quantity,v_refund);
 if v_sale.payment_method='cash' and v_refund>0 then insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by) values(v_session,'refund','outflow','cash',v_refund,v_return,p_idempotency_key,v_actor); end if;
 if not exists(select 1 from public.sale_items i left join (select sale_item_id,sum(quantity) quantity from public.return_items group by sale_item_id) r on r.sale_item_id=i.id where i.sale_id=p_sale_id and coalesce(r.quantity,0)<i.quantity) then
  perform set_config('app.rpc_operation','rpc_process_return',true); update public.sales set status='refunded' where id=p_sale_id;
 end if;
 perform private.finish_idempotency('rpc_process_service_return',p_idempotency_key,v_return);
 perform private.audit('service_returned','returns',v_return,null,jsonb_build_object('sale_id',p_sale_id,'sale_item_id',p_sale_item_id,'quantity',p_quantity,'amount',v_refund,'reason',trim(p_reason),'stock_changed',false));
 return v_return;
end; $$;

create or replace function public.rpc_correct_financial_entry(
 p_entry_id uuid,p_amount numeric,p_category text,p_description text,p_occurred_on date,p_reason text,p_idempotency_key uuid
) returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_actor uuid:=auth.uid();v_role public.app_role;v_original public.financial_entries%rowtype;v_id uuid;v_session uuid;v_delta numeric(14,2);v_flow text;v_kind text;
begin
 select role into v_role from public.profiles where id=v_actor;
 if v_role not in ('owner','admin') then raise exception 'Only administration may correct financial entries'; end if;
 if p_amount is null or p_amount<=0 or p_amount>999999999999.99 or scale(p_amount)>2
 or length(trim(coalesce(p_category,''))) not between 1 and 80 or length(trim(coalesce(p_description,''))) not between 1 and 240
 or p_occurred_on is null or p_occurred_on>(now() at time zone 'America/Mexico_City')::date
 or length(trim(coalesce(p_reason,''))) not between 3 and 240 then raise exception 'Invalid financial correction'; end if;
 v_id:=private.claim_idempotency('rpc_correct_financial_entry',p_idempotency_key,jsonb_build_object('entry',p_entry_id,'amount',p_amount,'category',p_category,'description',p_description,'date',p_occurred_on,'reason',p_reason));
 if v_id is not null then return v_id; end if;
 select * into v_original from public.financial_entries where id=p_entry_id for update;
 if not found or exists(select 1 from public.financial_entry_corrections where original_entry_id=p_entry_id) then raise exception 'Entry not found or already corrected'; end if;
 insert into public.financial_entry_corrections(original_entry_id,corrected_amount,corrected_category,corrected_description,corrected_on,reason,corrected_by)
 values(p_entry_id,p_amount,trim(p_category),trim(p_description),p_occurred_on,trim(p_reason),v_actor) returning id into v_id;
 if v_original.payment_method='cash' and p_amount<>v_original.amount then
  select id into v_session from public.cash_sessions where opened_by=v_actor and closed_at is null for update;
  if v_session is null then raise exception 'Open a new cash session to record the cash correction'; end if;
  v_delta:=abs(p_amount-v_original.amount);
  v_flow:=case when (v_original.kind in ('other_income','capital_contribution') and p_amount>v_original.amount)
                or (v_original.kind not in ('other_income','capital_contribution') and p_amount<v_original.amount)
               then 'inflow' else 'outflow' end;
  if v_flow='outflow' and private.cash_available(v_session)<v_delta then raise exception 'Not enough cash for correction'; end if;
  v_kind:=case when v_original.kind in ('other_income','capital_contribution') then 'income' when v_original.kind='equipment_investment' then 'investment' else 'expense' end;
  insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
   values(v_session,v_kind,v_flow,'cash',v_delta,v_id,p_idempotency_key,v_actor);
 end if;
 perform private.finish_idempotency('rpc_correct_financial_entry',p_idempotency_key,v_id);
 perform private.audit('financial_entry_corrected','financial_entries',p_entry_id,to_jsonb(v_original),jsonb_build_object('correction_id',v_id,'amount',p_amount,'category',p_category,'reason',p_reason));
 return v_id;
end; $$;

create or replace function public.rpc_audit_user_admin(p_action text,p_target uuid,p_metadata jsonb,p_idempotency_key uuid)
returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_id uuid;
begin
 select role into v_role from public.profiles where id=v_actor;
 if v_role is distinct from 'owner' then raise exception 'Only the owner may administer accounts'; end if;
 if p_action not in ('user_created','user_deactivated','user_reactivated','password_reset_requested') or p_target is null or jsonb_typeof(coalesce(p_metadata,'{}'::jsonb))<>'object' then raise exception 'Invalid user audit event'; end if;
 v_existing:=private.claim_idempotency('rpc_audit_user_admin',p_idempotency_key,jsonb_build_object('action',p_action,'target',p_target,'metadata',p_metadata));
 if v_existing is not null then return v_existing; end if;
 v_id:=p_target; perform private.finish_idempotency('rpc_audit_user_admin',p_idempotency_key,v_id);
 perform private.audit(p_action,'profiles',p_target,null,p_metadata); return v_id;
end; $$;

revoke all on function public.rpc_save_financial_category(public.financial_entry_kind,text,uuid) from public,anon;
revoke all on function public.rpc_record_financial_entry_v2(public.financial_entry_kind,text,text,numeric,text,date,text,text,uuid) from public,anon;
revoke all on function public.rpc_save_service(uuid,text,text,numeric,boolean,numeric,text,uuid) from public,anon;
revoke all on function public.rpc_create_service_sale(jsonb,text,uuid) from public,anon;
revoke all on function public.rpc_process_service_return(uuid,uuid,numeric,text,uuid) from public,anon;
revoke all on function public.rpc_correct_financial_entry(uuid,numeric,text,text,date,text,uuid) from public,anon;
revoke all on function public.rpc_audit_user_admin(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.rpc_save_financial_category(public.financial_entry_kind,text,uuid) to authenticated;
grant execute on function public.rpc_record_financial_entry_v2(public.financial_entry_kind,text,text,numeric,text,date,text,text,uuid) to authenticated;
grant execute on function public.rpc_save_service(uuid,text,text,numeric,boolean,numeric,text,uuid) to authenticated;
grant execute on function public.rpc_create_service_sale(jsonb,text,uuid) to authenticated;
grant execute on function public.rpc_process_service_return(uuid,uuid,numeric,text,uuid) to authenticated;
grant execute on function public.rpc_correct_financial_entry(uuid,numeric,text,text,date,text,uuid) to authenticated;
grant execute on function public.rpc_audit_user_admin(text,uuid,jsonb,uuid) to authenticated;
commit;
