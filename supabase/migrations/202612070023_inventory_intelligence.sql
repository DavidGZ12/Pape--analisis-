begin;
create function public.rpc_inventory_intelligence(p_from date,p_to date,p_a numeric default 80,p_b numeric default 95,p_page integer default 1)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,pg_temp as $$
declare
  v_days integer := p_to-p_from+1;
begin
  if not coalesce(public.is_active_business_account(),false)
     or not coalesce(public.is_owner_or_admin(),false) then
    raise exception 'Administrative analytics only' using errcode='42501';
  end if;
  if v_days is null or v_days not between 1 and 367
     or p_to>(now() at time zone 'America/Mexico_City')::date
     or p_a is null or p_b is null or not (0<p_a and p_a<p_b and p_b<=100)
     or p_page is null or p_page not between 1 and 100000 then
    raise exception 'Invalid inventory filters' using errcode='22023';
  end if;
  return (
    with movement as (
      select product_id, sum(abs(quantity)) filter(where kind='sale') units,
             count(*) movement_count
      from public.stock_movements
      where created_at >= (p_from::timestamp at time zone 'America/Mexico_City')
        and created_at < ((p_to+1)::timestamp at time zone 'America/Mexico_City')
      group by product_id
    ), inventory as (
      select p.id,p.sku,p.name,p.stock,p.min_stock,
             coalesce(m.units,0) units,
             p.stock*pc.average_cost value_at_cost,
             p.stock*p.sale_price potential_sales,
             coalesce(m.movement_count,0) movement_count
      from public.products p
      left join public.product_costs pc on pc.product_id=p.id
      left join movement m on m.product_id=p.id
      where p.is_active
    ), ranked as (
      select i.*,100*sum(units) over(order by units desc,id rows unbounded preceding)
                  /nullif(sum(units) over(),0) cumulative
      from inventory i
    ), paged as (
      select id,sku,name,stock::text,units::text,
             round(cumulative,2)::text pareto_pct,
             case when units=0 then 'Sin demanda'
                  when cumulative<=p_a or cumulative-100*units/nullif(sum(units) over(),0)<p_a then 'A'
                  when cumulative<=p_b or cumulative-100*units/nullif(sum(units) over(),0)<p_b then 'B'
                  else 'C' end abc,
             round(stock*v_days/nullif(units,0),2)::text coverage_days,
             round(value_at_cost,2)::text value_at_cost,
             round(potential_sales,2)::text potential_sales,
             round(potential_sales-value_at_cost,2)::text potential_profit,
             case when movement_count=0 and stock>0 then round(value_at_cost,2)::text end immobilized,
             stock<=min_stock low_stock,
             greatest(0,min_stock-stock)::text replenishment
      from ranked order by ranked.units desc,ranked.id limit 50 offset ((p_page-1)*50)
    )
    select jsonb_build_object('total',(select count(*) from inventory),
      'rows',coalesce((select jsonb_agg(to_jsonb(paged) order by paged.units::numeric desc,paged.id) from paged),'[]'::jsonb))
  );
end;
$$;
revoke all on function public.rpc_inventory_intelligence(date,date,numeric,numeric,integer) from public,anon;
grant execute on function public.rpc_inventory_intelligence(date,date,numeric,numeric,integer) to authenticated;
commit;