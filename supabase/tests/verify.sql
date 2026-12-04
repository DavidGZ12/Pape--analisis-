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
  second_sale_id uuid;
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
  second_sale_id:=public.rpc_create_sale('[{"product_id":"30000000-0000-0000-0000-000000000001","quantity":1}]','cash','40000000-0000-0000-0000-000000000005');
  perform public.rpc_close_cash(cash_id,115,'40000000-0000-0000-0000-000000000004');
  select close_snapshot into cash_snapshot from public.cash_sessions where id=cash_id;
  if cash_snapshot->>'expected_amount'<>'115.00' then raise exception 'Cash close expected snapshot is invalid: %',cash_snapshot; end if;
  begin
    update public.cash_sessions set counted_amount=999 where id=cash_id;
    raise exception 'Authenticated client could mutate a cash session';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- A post-close return belongs to a new session and cannot rewrite the old snapshot.
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
set role authenticated;
do $$
declare
  v_sale_id uuid;
  v_item_id uuid;
  new_session uuid;
  old_snapshot jsonb;
begin
  select close_snapshot into old_snapshot from public.cash_sessions
    where opened_by='00000000-0000-0000-0000-000000000002' and closed_at is not null order by closed_at desc limit 1;
  select s.id,i.id into v_sale_id,v_item_id from public.sales s join public.sale_items i on i.sale_id=s.id
    where s.cashier_id='00000000-0000-0000-0000-000000000002' and s.status='completed' and s.payment_method='cash'
    order by s.created_at desc limit 1;
  perform public.rpc_set_product_price('30000000-0000-0000-0000-000000000001',18,'40000000-0000-0000-0000-000000000006');
  perform public.rpc_receive_purchase('20000000-0000-0000-0000-000000000001','[{"product_id":"30000000-0000-0000-0000-000000000001","quantity":10,"unit_cost":20}]','transfer','40000000-0000-0000-0000-000000000009');
  if (select i.unit_price from public.sale_items i where i.sale_id=v_sale_id limit 1)<>15
     or (select i.unit_cost from public.sale_items i where i.sale_id=v_sale_id limit 1)<>10 then raise exception 'Price/cost update changed historical sale snapshot'; end if;
  if (select average_cost from public.product_costs where product_id='30000000-0000-0000-0000-000000000001')<>15.2632 then raise exception 'Purchase did not calculate weighted average cost'; end if;
  new_session:=public.rpc_open_cash(100,'40000000-0000-0000-0000-000000000007');
  perform public.rpc_process_return(v_sale_id,jsonb_build_array(jsonb_build_object('sale_item_id',v_item_id,'quantity',1)),'Devolución posterior al corte','40000000-0000-0000-0000-000000000008');
  if (select close_snapshot from public.cash_sessions where opened_by='00000000-0000-0000-0000-000000000002' and closed_at is not null order by closed_at desc limit 1) is distinct from old_snapshot then
    raise exception 'A post-close return modified the immutable cash snapshot';
  end if;
  if (select stock from public.products where id='30000000-0000-0000-0000-000000000001')<>20 then raise exception 'Return or purchase did not reconcile stock'; end if;
end $$;
reset role;

-- Public and anonymous callers must not have any privileged RPC execute grant.
do $$
begin
 if has_function_privilege('anon','public.rpc_create_sale(jsonb,text,uuid)','execute') then raise exception 'Anonymous sale RPC execute is granted'; end if;
 if has_function_privilege('authenticated','public.bootstrap_first_owner(uuid)','execute') then raise exception 'Authenticated users can bootstrap an owner'; end if;
 if not has_function_privilege('authenticated','public.rpc_create_sale(jsonb,text,uuid)','execute') then raise exception 'Authenticated seller cannot call authorized sale RPC'; end if;
end $$;
