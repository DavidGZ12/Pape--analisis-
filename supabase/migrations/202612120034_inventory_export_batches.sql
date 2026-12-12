begin;
create function public.rpc_inventory_export_batch(p_from date,p_to date,p_a numeric default 80,p_b numeric default 95,p_page integer default 1,p_metric text default 'units',p_size integer default 500)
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
     or p_metric is null or p_metric not in ('units','revenue','profit')
     or p_size is null or p_size not between 1 and 500
     or p_page is null or p_page not between 1 and 100000 then
    raise exception 'Invalid inventory filters' using errcode='22023';
  end if;
  return (
    with events as (
   select s.id sale_id,i.product_id,s.payment_method,s.created_at event_at,
     'sale'::text kind,i.quantity units,i.line_total revenue,i.discount,
     i.quantity*i.unit_cost cost,(i.product_id is null and not i.service_cost_known) unknown_cost
   from public.sales s join public.sale_items i on i.sale_id=s.id
   where i.product_id is not null and s.created_at>=p_from::timestamp at time zone 'America/Mexico_City' and s.created_at<(p_to+1)::timestamp at time zone 'America/Mexico_City'
   union all
   select s.id,i.product_id,s.payment_method,r.created_at,'refund',-ri.quantity,-ri.refund_amount,0::numeric,
     case when i.product_id is not null then -ri.quantity*i.unit_cost else 0 end,
     (i.product_id is null and not i.service_cost_known)
   from public.returns r join public.return_items ri on ri.return_id=r.id
   join public.sale_items i on i.id=ri.sale_item_id join public.sales s on s.id=r.sale_id
   where i.product_id is not null and r.created_at>=p_from::timestamp at time zone 'America/Mexico_City' and r.created_at<(p_to+1)::timestamp at time zone 'America/Mexico_City'
   union all
   select s.id,i.product_id,s.payment_method,s.cancelled_at,'cancel',
     -greatest(i.quantity-coalesce(prior.qty,0),0),
     -greatest(i.line_total-coalesce(prior.amount,0),0),0::numeric,
     case when i.product_id is not null then -greatest(i.quantity-coalesce(prior.qty,0),0)*i.unit_cost else 0 end,
     (i.product_id is null and not i.service_cost_known)
   from public.sales s join public.sale_items i on i.sale_id=s.id
   left join lateral (
     select sum(ri.quantity) qty,sum(ri.refund_amount) amount
     from public.return_items ri join public.returns r on r.id=ri.return_id
     where ri.sale_item_id=i.id and r.created_at<=s.cancelled_at
   ) prior on true
   where s.status='cancelled'
     and i.product_id is not null
     and s.cancelled_at>=p_from::timestamp at time zone 'America/Mexico_City' and s.cancelled_at<(p_to+1)::timestamp at time zone 'America/Mexico_City'
    ), performance as (
      select product_id,sum(units) net_units,sum(revenue) revenue,sum(revenue-cost) profit
      from events group by product_id
    ), movement as (
      select product_id, sum(abs(quantity)) filter(where kind='sale') units,
             count(*) movement_count
      from public.stock_movements
      where created_at >= (p_from::timestamp at time zone 'America/Mexico_City')
        and created_at < ((p_to+1)::timestamp at time zone 'America/Mexico_City')
      group by product_id
    ), inventory as (
      select p.id,p.sku,p.name,p.stock,p.min_stock,
             coalesce(m.units,0) units,
             coalesce(performance.net_units,0) net_units,
             coalesce(performance.revenue,0) revenue,
             coalesce(performance.profit,0) profit,
             case p_metric when 'units' then coalesce(performance.net_units,0)
               when 'revenue' then coalesce(performance.revenue,0)
               else coalesce(performance.profit,0) end contribution,
             p.stock*pc.average_cost value_at_cost,
             p.stock*p.sale_price potential_sales,
             coalesce(m.movement_count,0) movement_count
      from public.products p
      left join public.product_costs pc on pc.product_id=p.id
      left join movement m on m.product_id=p.id
      left join performance on performance.product_id=p.id
      where p.is_active
    ), ranked as (
      select i.*,100*sum(greatest(contribution,0)) over(order by contribution desc,id rows unbounded preceding)
                  /nullif(sum(greatest(contribution,0)) over(),0) cumulative,
             sum(greatest(contribution,0)) over() total_positive
      from inventory i
    ), paged as (
      select id,sku,name,stock::text,units::text,
             net_units::text,round(revenue,2)::text revenue,round(profit,2)::text profit,
             contribution::text,
             case when revenue>0 then round(100*profit/revenue,2)::text end margin_pct,
             case when contribution>0 then round(cumulative,2)::text end pareto_pct,
             case when contribution<0 then 'Negativa'
                  when contribution=0 and units=0 and net_units=0 then 'Sin demanda'
                  when contribution=0 then 'Sin aporte'
                  when cumulative-100*contribution/nullif(total_positive,0)<p_a then 'A'
                  when cumulative-100*contribution/nullif(total_positive,0)<p_b then 'B'
                  else 'C' end abc,
             round(stock*v_days/nullif(units,0),2)::text coverage_days,
             round(value_at_cost,2)::text value_at_cost,
             round(potential_sales,2)::text potential_sales,
             round(potential_sales-value_at_cost,2)::text potential_profit,
             case when movement_count=0 and stock>0 then round(value_at_cost,2)::text end immobilized,
             stock<=min_stock low_stock,
             greatest(0,min_stock-stock)::text replenishment
      from ranked order by ranked.contribution desc,ranked.id limit p_size offset ((p_page-1)*p_size)
    )
    select jsonb_build_object('total',(select count(*) from inventory),
      'rows',coalesce((select jsonb_agg(to_jsonb(paged) order by paged.contribution::numeric desc,paged.id) from paged),'[]'::jsonb))
  );
end;
$$;
revoke all on function public.rpc_inventory_export_batch(date,date,numeric,numeric,integer,text,integer) from public,anon;
grant execute on function public.rpc_inventory_export_batch(date,date,numeric,numeric,integer,text,integer) to authenticated;
commit;