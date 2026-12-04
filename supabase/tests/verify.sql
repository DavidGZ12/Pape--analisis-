\set ON_ERROR_STOP on
insert into auth.users(id,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001','{"name":"Owner test"}'),
 ('00000000-0000-0000-0000-000000000002','{"name":"Seller A"}'),
 ('00000000-0000-0000-0000-000000000003','{"name":"Seller B"}');

set request.jwt.claim.role='service_role';
set role service_role;
select public.bootstrap_first_owner('00000000-0000-0000-0000-000000000001');
reset role;
set request.jwt.claim.role='authenticated';
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';

insert into public.categories(id,name) values('10000000-0000-0000-0000-000000000001','Útiles');
insert into public.suppliers(id,name) values('20000000-0000-0000-0000-000000000001','Proveedor prueba');
insert into public.products(id,sku,name,category_id,supplier_id,unit,sale_price,stock,min_stock)
values('30000000-0000-0000-0000-000000000001','PENCIL-1','Lápiz de prueba','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pieza',15,10,2);
insert into public.products(id,sku,name,category_id,supplier_id,unit,sale_price,stock,min_stock)
values('30000000-0000-0000-0000-000000000002','PENCIL-2','Lápiz concurrente','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pieza',15,10,2);
insert into public.product_costs(product_id,average_cost) values
 ('30000000-0000-0000-0000-000000000001',10),
 ('30000000-0000-0000-0000-000000000002',10);

do $$
begin
  if (select count(*) from public.profiles where role='owner')<>1 then raise exception 'Expected exactly one bootstrap owner'; end if;
end $$;

-- Verify seller column isolation and idempotent sale/cancellation through the granted API.
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
set role authenticated;
do $$
declare
  sale_id uuid;
  duplicate_id uuid;
  cash_id uuid;
  cash_snapshot jsonb;
  stock_value numeric;
begin
  if (select count(*) from public.product_costs)<>0 then raise exception 'Seller can see product costs'; end if;
  begin
    perform count(*) from public.sale_items;
    raise exception 'Seller unexpectedly has direct access to historical sale line costs';
  exception when insufficient_privilege then null;
  end;
  cash_id:=public.rpc_open_cash(100,'40000000-0000-0000-0000-000000000003');
  sale_id:=public.rpc_create_sale('[{"product_id":"30000000-0000-0000-0000-000000000001","quantity":1}]','cash','40000000-0000-0000-0000-000000000001');
  duplicate_id:=public.rpc_create_sale('[{"product_id":"30000000-0000-0000-0000-000000000001","quantity":1}]','cash','40000000-0000-0000-0000-000000000001');
  if sale_id is distinct from duplicate_id then raise exception 'Idempotent sale returned a different identifier'; end if;
  if (select stock from public.products where id='30000000-0000-0000-0000-000000000001')<>9 then raise exception 'Duplicate sale changed stock twice'; end if;
  perform public.rpc_cancel_sale(sale_id,'Prueba de cancelación','40000000-0000-0000-0000-000000000002');
  perform public.rpc_cancel_sale(sale_id,'Prueba de cancelación','40000000-0000-0000-0000-000000000002');
  if (select stock from public.products where id='30000000-0000-0000-0000-000000000001')<>10 then raise exception 'Duplicate cancellation changed stock twice'; end if;
  perform public.rpc_close_cash(cash_id,100,'40000000-0000-0000-0000-000000000004');
  select close_snapshot into cash_snapshot from public.cash_sessions where id=cash_id;
  if cash_snapshot->>'expected_amount'<>'100.00' then raise exception 'Cash close expected snapshot is invalid: %',cash_snapshot; end if;
  begin
    update public.cash_sessions set counted_amount=999 where id=cash_id;
    raise exception 'Authenticated client could mutate a cash session';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Public and anonymous callers must not have any privileged RPC execute grant.
do $$
begin
 if has_function_privilege('anon','public.rpc_create_sale(jsonb,text,uuid)','execute') then raise exception 'Anonymous sale RPC execute is granted'; end if;
 if has_function_privilege('authenticated','public.bootstrap_first_owner(uuid)','execute') then raise exception 'Authenticated users can bootstrap an owner'; end if;
 if not has_function_privilege('authenticated','public.rpc_create_sale(jsonb,text,uuid)','execute') then raise exception 'Authenticated seller cannot call authorized sale RPC'; end if;
end $$;
