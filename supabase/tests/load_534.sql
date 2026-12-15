\set ON_ERROR_STOP on
begin;
set local statement_timeout='90s';
select set_config('plb.lab.scale', :'scale', true);
with simulated as (
  insert into public.sales(cashier_id,subtotal,total,payment_method,created_at)
  select '00000000-0000-0000-0000-000000000001',15,15,'transfer',
    (((now() at time zone 'America/Mexico_City')::date-1-(n%14))+time '12:00') at time zone 'America/Mexico_City'
  from generate_series(1,:scale) n
  returning id
)
insert into public.sale_items(sale_id,product_id,description,quantity,unit_price,unit_cost,line_total)
select s.id,p.id,'CI534 ficticio',1,15,10,15
from simulated s cross join lateral (select id from public.products order by sku limit 1) p;
analyze public.sales;
analyze public.sale_items;
set local request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set local role authenticated;
select (now() at time zone 'America/Mexico_City')::date-14 as day_from,
       (now() at time zone 'America/Mexico_City')::date-1 as day_to \gset
explain (analyze,buffers)
select sale_item_id from public.export_refund_lines
where created_at>=:'day_from'::date and created_at<(:'day_to'::date+1)
limit 100;
explain (analyze,buffers)
select id,sku from public.products where is_active and sku like 'TEST-%' order by sku limit 30;
explain (analyze,buffers)
select public.rpc_financial_summary(:'day_from'::date,:'day_to'::date);
explain (analyze,buffers)
select public.rpc_report_export('sale-lines',:'day_from'::date,:'day_to'::date,'transfer');
\echo Candidate cursor executor plan: no JSON aggregation or network serialization
explain (analyze,buffers)
select *
from public.export_sale_lines
where created_at>=(:'day_from'::date::timestamp at time zone 'America/Mexico_City')
  and created_at<((:'day_to'::date+1)::timestamp at time zone 'America/Mexico_City')
  and payment_method='transfer'
order by id;
do $$
declare
  start_day date:=(now() at time zone 'America/Mexico_City')::date-14;
  last_day date:=start_day+13;
  size integer:=current_setting('plb.lab.scale')::integer;
  result jsonb;
  durations double precision[]:='{}';
  started timestamptz;
  n integer;
begin
  for n in 1..(case when size<=10000 then 16 else 2 end) loop
    started:=clock_timestamp();
    result:=public.rpc_report_export('sale-lines',start_day,last_day,'transfer');
    durations:=array_append(durations,1000*extract(epoch from clock_timestamp()-started));
  end loop;
  if (select count(*) from jsonb_array_elements(result) r where r->>'description'='CI534 ficticio')<>size
      or (select count(distinct r->>'id') from jsonb_array_elements(result) r where r->>'description'='CI534 ficticio')<>size
      or (select sum((r->>'line_total')::numeric) from jsonb_array_elements(result) r where r->>'description'='CI534 ficticio')<>15*size then
    raise exception 'El corte del laboratorio no concilia';
  end if;
  raise notice 'LOAD534 scale=% samples=% bytes_json=% ms_p50/p95/p99=%',size,cardinality(durations),octet_length(result::text),
    (select percentile_cont(array[0.5,0.95,0.99]) within group(order by sample) from unnest(durations) sample);
end;
$$;
rollback;
