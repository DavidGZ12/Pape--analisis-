\set ON_ERROR_STOP on
begin;
set local request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set local role authenticated;
do $$
declare
 d date:=(now() at time zone 'America/Mexico_City')::date;
 r jsonb; f jsonb; inventory_row jsonb; criterion text; expected numeric; sid uuid; item uuid; pid uuid; n integer;
begin
 r:=public.rpc_commercial_analytics(d,d);
 f:=public.rpc_financial_summary(d,d);
 if (r->>'net_sales')::numeric is distinct from (f->>'net_sales')::numeric then
   raise exception 'Commercial revenue differs from financial report';
 end if;
 if (r->>'merchandise')::numeric+(r->>'services')::numeric<>(r->>'net_sales')::numeric then
   raise exception 'Merchandise/service split does not reconcile';
 end if;
 perform public.rpc_save_monthly_goal_once(date_trunc('month',d)::date,15000,5000,20,'Meta inicial CI','53300000-0000-4000-8000-000000000010');
 perform public.rpc_save_monthly_goal_once(date_trunc('month',d)::date,16000,5500,22,'Meta revisada CI','53300000-0000-4000-8000-000000000011');
 if (select count(*) from public.monthly_goal_history where reason in ('Meta inicial CI','Meta revisada CI') and recorded_by=auth.uid())<>2
    or (select sales_goal from public.monthly_goal_history where reason in ('Meta inicial CI','Meta revisada CI') order by id desc limit 1) is distinct from 16000::numeric then
   raise exception 'Monthly goal history failed to retain both revisions';
 end if;
 if public.rpc_save_monthly_goal_once(date_trunc('month',d)::date,17000,5500,22,'Meta idempotente','53300000-0000-4000-8000-000000000001')
    is distinct from public.rpc_save_monthly_goal_once(date_trunc('month',d)::date,17000,5500,22,'Meta idempotente','53300000-0000-4000-8000-000000000001') then
   raise exception 'Goal retry created a new revision';
 end if;
 if (select count(*) from public.monthly_goal_history where reason='Meta idempotente')<>1 then
   raise exception 'Goal retry writes incorrect revision count';
 end if;
 begin
   perform public.rpc_save_monthly_goal(date_trunc('month',d)::date,1,1,1,'Ruta antigua');
   raise exception 'Legacy goal writer remained callable';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.rpc_save_monthly_goal_once(date_trunc('month',d)::date,18000,5500,22,'Meta idempotente','53300000-0000-4000-8000-000000000001');
   raise exception 'Goal accepted a changed payload under the same key';
 exception when invalid_parameter_value then null;
 end;
 pid:=public.rpc_create_product('CI-ANALYTICS-1001','Analytics pencil',null,null,'pieza',0,15,0,gen_random_uuid());
 perform public.rpc_receive_purchase_packages('20000000-0000-0000-0000-000000000001',
   jsonb_build_array(jsonb_build_object('product_id',pid,'purchase_unit','Pieza','package_quantity','1100','units_per_purchase','1','package_cost','10')),
   'transfer',gen_random_uuid());
 if not exists(select 1 from public.cash_sessions where opened_by=auth.uid() and closed_at is null) then
   perform public.rpc_open_cash(0,gen_random_uuid());
 end if;
 for n in 1..1001 loop
   sid:=public.rpc_create_sale(jsonb_build_array(jsonb_build_object('product_id',pid,'quantity','1')),'transfer',gen_random_uuid());
 end loop;
 select id into item from public.sale_items where sale_id=sid;
 perform public.rpc_process_return(sid,jsonb_build_array(jsonb_build_object('sale_item_id',item,'quantity','0.5')),'Analytics partial return',gen_random_uuid());
 perform public.rpc_cancel_sale(sid,'Analytics remaining balance',gen_random_uuid());
 r:=public.rpc_commercial_analytics(d,d,'day','CI-ANALYTICS-1001','merchandise','transfer');
 if (r->>'gross_sales')::numeric<>15015 or (r->>'net_sales')::numeric<>15000
    or (r->>'refunds')::numeric<>7.5 or (r->>'cancellations')::numeric<>7.5
    or (r->>'transactions')::integer<>1001 or (r->>'gross_profit')::numeric<>5000
    or (r->'top_units'->0->>'units')::numeric<>1000 then
   raise exception 'Commercial report failed 1001-sale reconciliation: %',r;
 end if;
 r:=public.rpc_commercial_analytics_v2(d,d,'day','CI-ANALYTICS-1001','merchandise','transfer',
    p_seller=>auth.uid(),p_product=>pid,p_status=>'cancelled');
 if (r->>'gross_sales')::numeric is distinct from 15::numeric
    or (r->>'net_sales')::numeric is distinct from 0::numeric then
   raise exception 'Combined seller, product and status filters do not reconcile';
 end if;
 select entry into inventory_row
 from jsonb_array_elements(public.rpc_inventory_intelligence(d,d)->'rows') as entries(entry)
 where entry->>'id'=pid::text;
 if (inventory_row->>'stock')::numeric is distinct from 100::numeric
    or (inventory_row->>'units')::numeric is distinct from 1001::numeric
    or (inventory_row->>'coverage_days')::numeric is distinct from 0.10::numeric
    or inventory_row->>'abc' is distinct from 'A' then
   raise exception 'Inventory analytics expected 100 in stock, 1001 gross exits, coverage 0.10 and class A: %',inventory_row;
 end if;
 r:=public.rpc_commercial_analytics_v3(d,d,'day','CI-ANALYTICS-1001','merchandise','transfer');
 if (r->'series'->0->>'cumulative')::numeric is distinct from 15000::numeric
    or (r->'categories'->0->>'profit')::numeric is distinct from 5000::numeric
    or (r->'sellers'->0->>'revenue')::numeric is distinct from 15000::numeric
    or r->'sellers'->0->>'id' is distinct from auth.uid()::text then
   raise exception 'Cumulative, category or seller totals failed reconciliation: %',r;
 end if;
 r:=public.rpc_inventory_valuation(pid,d-1,d);
 if r->>'average_value' is not null
    or (r->'days'->0->>'stock')::numeric is distinct from 100::numeric
    or (r->'days'->0->>'cost')::numeric is distinct from 10::numeric
    or r->'days'->1->>'value' is not null then
   raise exception 'Inventory valuation lost the latest snapshot or fabricated history: %',r;
 end if;
 r:=public.rpc_financial_dimensions(d,d);
 f:=public.rpc_financial_summary(d,d);
 if (select coalesce(sum((entry->>'net')::numeric),0) from jsonb_array_elements(r->'methods') entry)
    is distinct from (f->>'net_cash_flow')::numeric then
   raise exception 'Payment methods do not reconcile: % vs %',r,f;
 end if;
 r:=public.rpc_commercial_analytics_v5(d,d,'day',null,'service');
 if not exists(select 1 from jsonb_array_elements(r->'service_profitability') x
               where x->>'description'='Copia de prueba' and x->>'service_id' is not null and (x->>'revenue')::numeric=10
                 and (x->>'cost')::numeric=5 and (x->>'profit')::numeric=5)
    or not exists(select 1 from jsonb_array_elements(r->'service_profitability') x
                  where x->>'description'='Servicio ficticio sin costo'
                    and x->'profit'='null'::jsonb and (x->>'unknown_events')::integer=1) then
   raise exception 'Service profit does not preserve historical cost or missing cost: %',r;
 end if;
 r:=public.rpc_inventory_movements(pid,d,d);
 if jsonb_array_length(r->'rows')<>50 or r->>'has_next' is distinct from 'true' then
   raise exception 'Movement history did not page an inventory with more than 1000 events';
 end if;
 if public.rpc_save_supply_parameters(pid,'20000000-0000-0000-0000-000000000001',4,5,'Plazo confirmado fixture','53300000-0000-4000-8000-000000000020')
    is distinct from public.rpc_save_supply_parameters(pid,'20000000-0000-0000-0000-000000000001',4,5,'Plazo confirmado fixture','53300000-0000-4000-8000-000000000020') then
   raise exception 'Supply retry created another revision';
 end if;
 if (select count(*) from public.supply_parameter_history where product_id=pid and recorded_by=auth.uid() and lead_days=4 and safety_units=5)<>1 then
   raise exception 'Supply settings audit mismatch';
 end if;
 r:=public.rpc_inventory_findings(d,d,15,1,500);
 if not exists(select from jsonb_array_elements(r->'rows') x
   where x->>'id'=pid::text and x->>'rule'='demand' and x->>'estimated'='false')
 or not exists(select from jsonb_array_elements(r->'rows') x
   where x->>'id'=pid::text and x->>'rule'='reorder' and x->>'estimated'='true') then
   raise exception 'Complete finding universe missed demand or replenishment: %',r;
 end if;
 r:=public.rpc_financial_flow_series(d,d,'day');
 f:=public.rpc_financial_summary(d,d);
 if (select sum((x->>'net')::numeric) from jsonb_array_elements(r->'methods') x)
    is distinct from (f->>'net_cash_flow')::numeric
    or (r->'series'->0->>'net')::numeric is distinct from (f->>'net_cash_flow')::numeric
    or exists (select 1 from jsonb_array_elements(r->'methods') x
      where (x->>'inflow')::numeric-(x->>'outflow')::numeric<>(x->>'net')::numeric) then
   raise exception 'Financial flow did not reconcile: %',r;
 end if;
 foreach criterion in array array['units','revenue','profit'] loop
   expected:=case criterion when 'units' then 1000 when 'revenue' then 15000 else 5000 end;
   select entry into inventory_row
   from jsonb_array_elements(public.rpc_inventory_intelligence_v2(d,d,80,95,1,criterion)->'rows') as entries(entry)
   where entry->>'id'=pid::text;
   if (inventory_row->>'contribution')::numeric is distinct from expected
      or inventory_row->>'abc' is distinct from 'A'
      or not coalesce((inventory_row->>'pareto_pct')::numeric between 0 and 100,false) then
     raise exception 'ABC contribution or Pareto mismatch for %: %',criterion,inventory_row;
   end if;
 end loop;
 r:=public.rpc_commercial_analytics(d,d,'day','CI-NONEXISTENT');
 if (r->>'net_sales')::numeric<>0 or r->>'average_ticket' is not null or jsonb_array_length(r->'series')<>0 then
   raise exception 'Empty report must not invent sales or ticket';
 end if;
 begin
   perform public.rpc_commercial_analytics(d,d,'invalid');
   raise exception 'Invalid grouping accepted';
 exception when invalid_parameter_value then null;
 end;
end $$;
reset role;
-- Controlled closes: two fully observed prior days at 100 and 200 MXN.
insert into public.inventory_valuation_history(product_id,stock,unit_cost,sale_price,recorded_at)
select p.id,v.stock,10,15,((now() at time zone 'America/Mexico_City')::date-v.days+time '00:00') at time zone 'America/Mexico_City'
from public.products p cross join (values (2,10),(1,20)) v(days,stock)
where p.sku='CI-ANALYTICS-1001';
set local role authenticated;
do $$
declare d date:=(now() at time zone 'America/Mexico_City')::date; v jsonb;
begin
 v:=public.rpc_inventory_valuation((select id from public.products where sku='CI-ANALYTICS-1001'),d-2,d-1);
 if (v->>'average_value')::numeric is distinct from 150::numeric then
   raise exception 'Historical daily average differs from the two recorded closes: %',v;
 end if;
end $$;
reset role;
set local request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000002"}';
set local role authenticated;
do $$ begin
 begin
  perform public.rpc_commercial_analytics(current_date,current_date);
  raise exception 'Seller obtained administrative analytics';
 exception when insufficient_privilege then null;
 end;
 begin
  perform public.rpc_inventory_intelligence(current_date,current_date);
  raise exception 'Seller obtained inventory intelligence';
 exception when insufficient_privilege then null;
 end;
 begin
  perform public.rpc_inventory_intelligence_v2(current_date,current_date);
  raise exception 'Seller obtained ABC v2';
 exception when insufficient_privilege then null;
 end;
 if exists(select 1 from public.export_sale_lines) or exists(select 1 from public.export_purchase_lines)
    or exists(select 1 from public.export_refund_lines) or exists(select 1 from public.export_cancellation_totals) then
   raise exception 'Seller read administrative export views';
 end if;
 if exists(select 1 from public.supply_parameter_history) then
   raise exception 'Seller read supply settings';
 end if;
 if exists(select 1 from public.monthly_goal_history) then
   raise exception 'Seller read goal history';
 end if;
 begin
   perform public.rpc_save_monthly_goal(date '2026-12-01',100,20,10,'Denied');
   raise exception 'Seller saved monthly goal';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
do $$ begin
 if has_function_privilege('anon','public.rpc_commercial_analytics(date,date,text,text,text,text)','execute') then
   raise exception 'Anonymous analytics access granted';
 end if;
end $$;
-- Evaluate the same bounded history lookup used by the dashboard against the populated fixture.
explain (analyze,buffers)
select id,stock,unit_cost
from public.inventory_valuation_history
where product_id=(select id from public.products where sku='CI-ANALYTICS-1001')
  and recorded_at<clock_timestamp()
order by recorded_at desc,id desc limit 1;
-- Application-level latency and buffers on the controlled commercial fixture.
set local request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set local role authenticated;
\echo Dashboard and product/category/service profitability
explain (analyze,buffers) select public.rpc_commercial_analytics((now() at time zone 'America/Mexico_City')::date,(now() at time zone 'America/Mexico_City')::date);
\echo ABC and Pareto, all active products ranked before the first batch
explain (analyze,buffers) select public.rpc_inventory_export_batch((now() at time zone 'America/Mexico_City')::date,(now() at time zone 'America/Mexico_City')::date,80,95,1,'profit',500);
\echo Stock movement detail
explain (analyze,buffers) select public.rpc_inventory_movements(p_from=>(now() at time zone 'America/Mexico_City')::date,p_to=>(now() at time zone 'America/Mexico_City')::date,p_product=>(select id from public.products where sku='CI-ANALYTICS-1001'),p_page=>1);
\echo Financial movement series and payment methods
explain (analyze,buffers) select public.rpc_financial_flow_series((now() at time zone 'America/Mexico_City')::date,(now() at time zone 'America/Mexico_City')::date,'day');
\echo Supplier cost insights
explain (analyze,buffers) select public.rpc_supplier_cost_insights((now() at time zone 'America/Mexico_City')::date,(now() at time zone 'America/Mexico_City')::date,1);
\echo Complete inventory findings
explain (analyze,buffers) select public.rpc_inventory_findings((now() at time zone 'America/Mexico_City')::date,(now() at time zone 'America/Mexico_City')::date,15,1,50);
\echo Sale line export
explain (analyze,buffers)
select id,created_at,line_total from public.export_sale_lines
where created_at>=current_date::timestamp and created_at<(current_date+1)::timestamp
order by id desc limit 500;
reset role;
-- Add a varied catalog and commercial activity after the legacy fixture assertions.
insert into public.categories(id,name) values ('53300000-0000-4000-8000-000000000031','CI segunda categoría'),
       ('53300000-0000-4000-8000-000000000033','CI primera categoría');
insert into public.suppliers(id,name) values ('53300000-0000-4000-8000-000000000032','CI segundo proveedor'),
       ('53300000-0000-4000-8000-000000000034','CI primer proveedor');
insert into public.products(sku,name,category_id,supplier_id,unit,sale_price,stock,min_stock)
select 'CI-EXPORT-'||lpad(n::text,4,'0'),'Artículo ficticio '||n,
 case when n%2=0 then '53300000-0000-4000-8000-000000000031'::uuid else '53300000-0000-4000-8000-000000000033'::uuid end,
 case when n%2=0 then '53300000-0000-4000-8000-000000000032'::uuid else '53300000-0000-4000-8000-000000000034'::uuid end,
 'pieza',15,2,3 from generate_series(1,1051) n;
insert into public.product_costs(product_id,average_cost)
select id,10 from public.products where sku like 'CI-EXPORT-%';
-- Two supplier vintages with independent historical unit costs.
with purchases as (
 insert into public.purchase_orders(supplier_id,reference,subtotal,payment_method,created_by,idempotency_key,created_at)
 select supplier_id,'CI-SNAPSHOT-'||phase,phase*count(*),'transfer',
   '00000000-0000-0000-0000-000000000001'::uuid,gen_random_uuid(),now()-make_interval(days=>2-phase)
 from public.products cross join (values (1),(2)) v(phase)
 where sku like 'CI-EXPORT-%'
 group by supplier_id,phase
 returning id,supplier_id,reference
)
insert into public.purchase_items(purchase_id,product_id,quantity,unit_cost,line_total)
select purchases.id,p.id,1,right(purchases.reference,1)::numeric,right(purchases.reference,1)::numeric
from purchases join public.products p using(supplier_id) where p.sku like 'CI-EXPORT-%';
-- One partially refunded and then cancelled ticket per synthetic SKU on the prior business day.
with generated as materialized (
  select id product_id,name,gen_random_uuid() sale_id
  from public.products where sku like 'CI-EXPORT-%'
), reversed_sales as (
  insert into public.sales(id,cashier_id,status,subtotal,total,payment_method,created_at,cancelled_at)
  select sale_id,'00000000-0000-0000-0000-000000000001','cancelled',15,15,'card',
      ((((now() at time zone 'America/Mexico_City')::date-1)+time '09:00') at time zone 'America/Mexico_City'),
      ((((now() at time zone 'America/Mexico_City')::date-1)+time '10:00') at time zone 'America/Mexico_City')
  from generated returning id,created_at
), reversed_lines as (
  insert into public.sale_items(sale_id,product_id,description,quantity,unit_price,unit_cost,line_total)
  select s.id,g.product_id,g.name,1,15,10,15
  from reversed_sales s join generated g on g.sale_id=s.id returning id,sale_id
), partial_refunds as (
  insert into public.returns(sale_id,processed_by,reason,amount,idempotency_key,created_at)
  select id,'00000000-0000-0000-0000-000000000001','Fixture masivo de devolución parcial',7.5,gen_random_uuid(),
    created_at+interval '30 minutes' from reversed_sales returning id,sale_id,created_at
)
insert into public.return_items(return_id,sale_item_id,quantity,refund_amount,created_at)
select r.id,i.id,0.5,7.5,r.created_at from partial_refunds r join reversed_lines i on i.sale_id=r.sale_id;
-- Imported fictitious historical fixtures have known, unknown and physical direct costs.
with historical as (
 insert into public.sales(cashier_id,subtotal,total,payment_method,created_at)
 select '00000000-0000-0000-0000-000000000001'::uuid,19,19,'transfer',
      ((((now() at time zone 'America/Mexico_City')::date-n)+time '12:00') at time zone 'America/Mexico_City')
 from generate_series(1,8) n returning id,created_at
)
insert into public.sale_items(sale_id,product_id,description,quantity,unit_price,unit_cost,line_total,service_cost_known)
select s.id,p.id,p.name,1,15,10,15,false
  from historical s join public.products p on p.sku='CI-EXPORT-'||lpad(extract(day from s.created_at)::integer::text,4,'0')
union all
select id,null,'Servicio CI con costo',1,2,1,2,true from historical
union all
select id,null,'Servicio CI sin costo',1,2,0,2,false from historical;
set local role authenticated;
do $$
declare d date:=(now() at time zone 'America/Mexico_City')::date; r jsonb; item record; pid uuid;
begin
 if not exists(select 1 from public.cash_sessions where opened_by=auth.uid() and closed_at is null) then
   perform public.rpc_open_cash(0,gen_random_uuid());
 end if;
 for item in select id from public.products where sku like 'CI-EXPORT-%' order by sku limit 26 loop
   perform public.rpc_create_sale(jsonb_build_array(jsonb_build_object('product_id',item.id,'quantity','1')),'transfer',gen_random_uuid());
 end loop;
 r:=public.rpc_product_profit_export(d,d,p_kind=>'merchandise',p_payment=>'transfer',p_seller=>auth.uid(),p_status=>'completed');
 if (select count(*) from jsonb_array_elements(r) entry where entry->>'sku' like 'CI-EXPORT-%')<>26
 or (select sum((entry->>'profit')::numeric) from jsonb_array_elements(r) entry where entry->>'sku' like 'CI-EXPORT-%')<>130 then
   raise exception 'Full profitability did not reconcile beyond Top 20';
 end if;
 r:=public.rpc_inventory_export_batch(d,d,80,95,1,'profit',0)->'rows';
 if (select count(distinct entry->>'id') from jsonb_array_elements(r) entry where entry->>'sku' like 'CI-EXPORT-%')<>1051 then
   raise exception 'ABC snapshot lost catalog records';
 end if;
 r:=public.rpc_inventory_findings(d,d,15,1,0)->'rows';
 if (select count(distinct entry->>'id') from jsonb_array_elements(r) entry
      where entry->>'sku' like 'CI-EXPORT-%' and entry->>'rule'='minimum')<>1051 then
   raise exception 'Inventory insights snapshot lost catalog records';
 end if;
 select id into pid from public.products where sku='CI-ANALYTICS-1001';
 r:=public.rpc_inventory_movements(pid,d,d,0)->'rows';
 if jsonb_array_length(r)<1001 or jsonb_array_length(r)<>(select count(distinct entry->>'id') from jsonb_array_elements(r) entry) then
   raise exception 'Inventory movement snapshot lost or duplicated records';
 end if;
 r:=public.rpc_supplier_cost_insights(d,d,0)->'rows';
 if (select count(distinct entry->>'product_id') from jsonb_array_elements(r) entry where entry->>'sku' like 'CI-EXPORT-%')<>1051
 or (select sum((entry->>'impact')::numeric) from jsonb_array_elements(r) entry where entry->>'sku' like 'CI-EXPORT-%')<>1051 then
   raise exception 'Supplier findings lost records or monetary impact';
 end if;
 r:=public.rpc_report_export('purchase-lines',d-1,d,'transfer');
 if (select count(distinct entry->>'id') from jsonb_array_elements(r) entry
     where entry->>'reference' like 'CI-SNAPSHOT-%')<>2102
 or (select sum((entry->>'line_total')::numeric) from jsonb_array_elements(r) entry
     where entry->>'reference' like 'CI-SNAPSHOT-%')<>3153 then
   raise exception 'Purchase line snapshot did not reconcile';
 end if;
 r:=public.rpc_report_export('refund-lines',d-1,d-1,'card');
 if jsonb_array_length(r)<1051 or jsonb_array_length(r)<>(select count(distinct entry->>'id') from jsonb_array_elements(r) entry)
 or (select sum((entry->>'refund_amount')::numeric) from jsonb_array_elements(r) entry)<>7882.50 then
   raise exception 'Bulk refund rows did not reconcile';
 end if;
 r:=public.rpc_report_export('cancellations',d-1,d-1,'card');
 if jsonb_array_length(r)<1051 or jsonb_array_length(r)<>(select count(distinct entry->>'id') from jsonb_array_elements(r) entry)
 or (select sum((entry->>'cancellation_amount')::numeric) from jsonb_array_elements(r) entry)<>7882.50 then
   raise exception 'Bulk cancellations did not reconcile after prior refund';
 end if;
 r:=public.rpc_report_export('sale-lines',d,d,'transfer');
 if (select count(distinct entry->>'id') from jsonb_array_elements(r) entry where entry->>'product_id'=pid::text)<>1001
 or (select sum((entry->>'line_total')::numeric) from jsonb_array_elements(r) entry where entry->>'product_id'=pid::text)<>15015 then
   raise exception 'Part sales snapshot did not reconcile';
 end if;
end $$;
\echo Full sale line snapshot on distributed catalog
explain (analyze,buffers) select public.rpc_report_export('sale-lines',(now() at time zone 'America/Mexico_City')::date,(now() at time zone 'America/Mexico_City')::date,'transfer');
\echo Full ABC snapshot on 1051 additional products
explain (analyze,buffers) select public.rpc_inventory_export_batch((now() at time zone 'America/Mexico_City')::date,(now() at time zone 'America/Mexico_City')::date,80,95,1,'profit',0);
\echo Full product profitability snapshot on distributed catalog
explain (analyze,buffers) select public.rpc_product_profit_export((now() at time zone 'America/Mexico_City')::date-8,(now() at time zone 'America/Mexico_City')::date);
\echo Executive financial summary over historical and current sales
explain (analyze,buffers) select public.rpc_financial_summary((now() at time zone 'America/Mexico_City')::date-8,(now() at time zone 'America/Mexico_City')::date);
\echo Full supplier findings snapshot on 1051 additional products
explain (analyze,buffers) select public.rpc_supplier_cost_insights((now() at time zone 'America/Mexico_City')::date,(now() at time zone 'America/Mexico_City')::date,0);
\echo Full findings snapshot on 1051 additional products
explain (analyze,buffers) select public.rpc_inventory_findings((now() at time zone 'America/Mexico_City')::date,(now() at time zone 'America/Mexico_City')::date,15,1,0);
reset role;
rollback;
