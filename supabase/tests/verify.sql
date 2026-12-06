\set ON_ERROR_STOP on
insert into auth.users(id,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001','{"name":"Owner test"}'),
 ('00000000-0000-0000-0000-000000000002','{"name":"Seller A"}'),
 ('00000000-0000-0000-0000-000000000003','{"name":"Admin target"}'),
 ('00000000-0000-0000-0000-000000000004','{"name":"Seller C"}');

set request.jwt.claims='{"role":"service_role"}';
set role service_role;
select public.bootstrap_first_owner('00000000-0000-0000-0000-000000000001');
do $$
declare denied boolean:=false;
begin
  begin perform public.bootstrap_first_owner('00000000-0000-0000-0000-000000000002');
  exception when others then denied:=true;
  end;
  if not denied then raise exception 'Bootstrap accepted a second owner'; end if;
end $$;
reset role;
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set role authenticated;
select public.rpc_set_profile_role('00000000-0000-0000-0000-000000000003','admin','40000000-0000-0000-0000-000000000010');
reset role;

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
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000002"}';
set role authenticated;
do $$
declare
  sale_id uuid;
  second_sale_id uuid;
  partial_sale_id uuid;
  partial_item_id uuid;
  partial_return_id uuid;
  partial_cancel_id uuid;
  cancellation_key uuid:='40000000-0000-0000-0000-000000000013';
  duplicate_id uuid;
  cash_id uuid;
  cash_snapshot jsonb;
  stock_value numeric;
  escalation_denied boolean:=false;
  report_before jsonb;
  report_after jsonb;
  income_before jsonb;
  income_after jsonb;
  report_day date:=(now() at time zone 'America/Mexico_City')::date;
begin
  if (select count(*) from public.product_costs)<>0 then raise exception 'Seller can see product costs'; end if;
  if (select count(*) from public.sale_items)<>0 then raise exception 'Seller can see restricted historical sale lines'; end if;
  if (select count(*) from public.financial_entries)<>0 then raise exception 'Seller can see financial entries'; end if;
  if (select count(*) from public.supplier_product_prices)<>0 then raise exception 'Seller can see supplier price history'; end if;
  begin
    perform public.rpc_save_supplier(null,'Proveedor vendedor',null,null,null,'40000000-0000-0000-0000-000000000020');
    raise exception 'Seller created a supplier';
  exception when others then
    if sqlerrm='Seller created a supplier' then raise; end if;
  end;
  begin
    perform public.rpc_set_profile_role('00000000-0000-0000-0000-000000000002','admin','40000000-0000-0000-0000-000000000011');
  exception when others then escalation_denied:=true;
  end;
  if not escalation_denied then raise exception 'Seller escalated to administrator'; end if;
  cash_id:=public.rpc_open_cash(100,'40000000-0000-0000-0000-000000000003');
  sale_id:=public.rpc_create_sale('[{"product_id":"30000000-0000-0000-0000-000000000001","quantity":1}]','cash','40000000-0000-0000-0000-000000000001');
  duplicate_id:=public.rpc_create_sale('[{"product_id":"30000000-0000-0000-0000-000000000001","quantity":1}]','cash','40000000-0000-0000-0000-000000000001');
  if sale_id is distinct from duplicate_id then raise exception 'Idempotent sale returned a different identifier'; end if;
  if (select stock from public.products where id='30000000-0000-0000-0000-000000000001')<>9 then raise exception 'Duplicate sale changed stock twice'; end if;
  perform public.rpc_cancel_sale(sale_id,'Prueba de cancelación','40000000-0000-0000-0000-000000000002');
  perform public.rpc_cancel_sale(sale_id,'Prueba de cancelación','40000000-0000-0000-0000-000000000002');
  if (select stock from public.products where id='30000000-0000-0000-0000-000000000001')<>10 then raise exception 'Duplicate cancellation changed stock twice'; end if;
  second_sale_id:=public.rpc_create_sale('[{"product_id":"30000000-0000-0000-0000-000000000001","quantity":1}]','cash','40000000-0000-0000-0000-000000000005');
  -- Regression: a partial refund exists before cancelling the remaining sale.
  -- The old implementation refunded all $60 and restored all 4 pieces again.
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}',true);
  report_before:=public.rpc_financial_summary(report_day,report_day);
  select to_jsonb(x) into income_before from public.rpc_income_breakdown(report_day,report_day) x
   where x.income_type='merchandise' and x.category='Mercancía';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000002"}',true);
  partial_sale_id:=public.rpc_create_sale('[{"product_id":"30000000-0000-0000-0000-000000000001","quantity":4}]','cash','40000000-0000-0000-0000-000000000014');
  select sale_item_id into partial_item_id from public.rpc_sale_items_for_current_user(partial_sale_id) limit 1;
  partial_return_id:=public.rpc_process_return(partial_sale_id,
    jsonb_build_array(jsonb_build_object('sale_item_id',partial_item_id,'quantity',1)),
    'Devolución parcial antes de cancelación','40000000-0000-0000-0000-000000000015');
  partial_cancel_id:=public.rpc_cancel_sale(partial_sale_id,'Cancelación del saldo pendiente',cancellation_key);
  if public.rpc_cancel_sale(partial_sale_id,'Cancelación del saldo pendiente',cancellation_key) is distinct from partial_cancel_id then
    raise exception 'Repeated cancel did not preserve idempotent result';
  end if;
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}',true);
  if (select amount from public.returns where id=partial_return_id)<>15 then raise exception 'Partial refund amount is invalid'; end if;
  if (select coalesce(sum(amount),0) from public.cash_movements where kind='refund' and reference_id in (partial_sale_id,partial_return_id))<>60 then
    raise exception 'Partial return plus cancellation refunded more than the original $60';
  end if;
  if (select coalesce(sum(quantity),0) from public.stock_movements where kind='return' and reference_id=partial_sale_id)<>4 then
    raise exception 'Partial return plus cancellation restored other than the four sold pieces';
  end if;
  if (select stock from public.products where id='30000000-0000-0000-0000-000000000001')<>9 then
    raise exception 'Partial return plus cancellation did not reconcile stock to 9';
  end if;
  report_after:=public.rpc_financial_summary(report_day,report_day);
  select to_jsonb(x) into income_after from public.rpc_income_breakdown(report_day,report_day) x
   where x.income_type='merchandise' and x.category='Mercancía';
  if round((report_after->>'cancellations')::numeric-(report_before->>'cancellations')::numeric,2)<>45
     or round((report_after->>'refunds')::numeric-(report_before->>'refunds')::numeric,2)<>15
     or round((report_after->>'net_sales')::numeric-(report_before->>'net_sales')::numeric,2)<>0 then
    raise exception 'Partial cancellation report double-counted the earlier refund: before %, after %',report_before,report_after;
  end if;
  if round((income_after->>'gross_amount')::numeric-coalesce((income_before->>'gross_amount')::numeric,0),2)<>60
     or round((income_after->>'cancellation_amount')::numeric-coalesce((income_before->>'cancellation_amount')::numeric,0),2)<>45
     or round((income_after->>'refund_amount')::numeric-coalesce((income_before->>'refund_amount')::numeric,0),2)<>15
     or round((income_after->>'net_amount')::numeric-coalesce((income_before->>'net_amount')::numeric,0),2)<>0 then
    raise exception 'Income breakdown did not separate sale, partial refund and cancellation: before %, after %',income_before,income_after;
  end if;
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

-- An administrator cannot promote a user to owner.
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000003"}';
set role authenticated;
do $$
declare denied boolean:=false;
begin
  begin
    perform public.rpc_set_profile_role('00000000-0000-0000-0000-000000000004','owner','40000000-0000-0000-0000-000000000012');
  exception when others then denied:=true;
  end;
  if not denied then raise exception 'Administrator escalated a user to owner'; end if;
end $$;
reset role;

-- A post-close return belongs to a new session and cannot rewrite the old snapshot.
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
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

-- Phase 5.3.1: authorized supplier CRUD, supplier price history, and product favorites.
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set role authenticated;
do $$
declare
  supplier_id uuid;
  repeated_id uuid;
  price_id uuid;
begin
  supplier_id:=public.rpc_save_supplier(null,'Proveedor fase 5.3.1','5550100','proveedor@test.invalid','Registro ficticio','40000000-0000-0000-0000-000000000021');
  repeated_id:=public.rpc_save_supplier(null,'Proveedor fase 5.3.1','5550100','proveedor@test.invalid','Registro ficticio','40000000-0000-0000-0000-000000000021');
  if supplier_id is distinct from repeated_id then raise exception 'Supplier idempotency returned a different id'; end if;
  price_id:=public.rpc_record_supplier_price(supplier_id,'30000000-0000-0000-0000-000000000001','Caja',30,100,'40000000-0000-0000-0000-000000000022');
  if (select base_unit_cost from public.supplier_product_prices where id=price_id)<>3.3333 then raise exception 'Supplier package price conversion is wrong'; end if;
  perform public.rpc_update_product_display('30000000-0000-0000-0000-000000000001','https://example.test/pencil.jpg',true,'40000000-0000-0000-0000-000000000023');
  if not (select is_favorite from public.products where id='30000000-0000-0000-0000-000000000001') then raise exception 'Favorite flag was not saved'; end if;
end $$;
reset role;
