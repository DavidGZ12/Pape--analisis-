begin;
-- The export mode returns an ordered result in one PostgreSQL statement.
create or replace function public.rpc_inventory_export_batch(p_from date,p_to date,p_a numeric default 80,p_b numeric default 95,p_page integer default 1,p_metric text default 'units',p_size integer default 500)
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
     or p_size is null or p_size not between 0 and 500 or (p_size=0 and p_page<>1)
     or p_page is null or p_page not between 1 and 100000 then
    raise exception 'Invalid inventory filters' using errcode='22023';
  end if;
  return (
    with performance as (
      select * from private.inventory_net_performance(p_from,p_to)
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
      from ranked order by ranked.contribution desc,ranked.id limit nullif(p_size,0) offset ((p_page-1)*p_size)
    )
    select jsonb_build_object('total',(select count(*) from inventory),
      'rows',coalesce((select jsonb_agg(to_jsonb(paged) order by paged.contribution::numeric desc,paged.id) from paged),'[]'::jsonb))
  );
end;
$$;
create or replace function public.rpc_inventory_findings(p_from date,p_to date,p_margin numeric default 15,p_page integer default 1,p_size integer default 50)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_days integer:=p_to-p_from+1;
begin
 if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
   raise exception 'Administrative inventory only' using errcode='42501';
 end if;
 if v_days is null or v_days not between 1 and 367
   or p_to>(now() at time zone 'America/Mexico_City')::date
   or p_margin is null or p_margin not between 0 and 100
   or p_page is null or p_page not between 1 and 100000
   or p_size is null or p_size not between 0 and 500 or (p_size=0 and p_page<>1) then
   raise exception 'Invalid findings query' using errcode='22023';
 end if;
 return (
  with performance as (
    select * from private.inventory_net_performance(p_from,p_to)
  ), movements as (
    select distinct product_id from public.stock_movements
    where created_at >= (p_from::timestamp at time zone 'America/Mexico_City')
      and created_at < ((p_to+1)::timestamp at time zone 'America/Mexico_City')
  ), products as (
    select p.id,p.sku,p.stock,p.min_stock,c.average_cost,t.net_units,t.profit,
           case when t.revenue>0 then 100*t.profit/t.revenue end margin,
           m.product_id is not null moved
    from public.products p left join performance t on t.product_id=p.id
    left join public.product_costs c on c.product_id=p.id
    left join movements m on m.product_id=p.id
    where p.is_active
  ), high_demand as (
    select percentile_disc(0.9) within group (order by net_units) threshold from products where net_units>0
  ), settings as (
    select distinct on (h.product_id,h.supplier_id) h.product_id,h.supplier_id,h.lead_days,h.safety_units,s.name
    from public.supply_parameter_history h join public.suppliers s on s.id=h.supplier_id
    order by h.product_id,h.supplier_id,h.recorded_at desc,h.id desc
  ), findings as (
    select p.id,p.sku,''::text supplier_id,''::text supplier,r.rule,r.title,r.priority,r.evidence,r.formula,
           r.impact_mxn,r.action,r.estimated
    from products p cross join high_demand d
    cross join lateral (values
      ('loss','Pérdida bruta',1,round(p.profit,2)::text||' MXN','Ingreso neto menos costo directo histórico',
        round(p.profit,2),'Revisar precios, devoluciones y costos.',false,p.profit<0),
      ('margin','Margen bajo',2,round(p.margin,2)::text||' %','Utilidad bruta ÷ ingreso neto × 100',
        null::numeric,'Revisar margen contra el objetivo configurado.',false,p.margin<p_margin and p.profit>=0),
      ('demand','Alta demanda',2,round(p.net_units/v_days,2)::text||' unidades por día','Unidades netas en o sobre el percentil 90 de los SKU con demanda positiva',
        null::numeric,'Revisar disponibilidad y regularidad del suministro.',false,p.net_units>0 and p.net_units>=d.threshold),
      ('idle','Inventario inmovilizado',2,p.stock::text||' unidades sin movimiento','Stock positivo con cero movimientos durante el periodo',
        round(p.stock*p.average_cost,2),'Revisar oportunidades de devolución o liquidación.',false,p.stock>0 and not p.moved),
      ('minimum','Stock bajo el mínimo',1,p.stock::text||' de '||p.min_stock::text||' unidades','Stock actual menor que el mínimo del catálogo',
        null::numeric,'Confirmar existencias y condiciones con el proveedor.',false,p.stock<p.min_stock),
      ('coverage','Cobertura superior a 90 días',2,round(p.stock*v_days/nullif(p.net_units,0),2)::text||' días',
        'Stock actual ÷ demanda neta promedio por día',null::numeric,'Revisar ritmo de salida antes de reponer.',true,
        p.net_units>0 and p.stock*v_days/nullif(p.net_units,0)>90)
    ) r(rule,title,priority,evidence,formula,impact_mxn,action,estimated,triggered)
    where r.triggered
    union all
    select p.id,p.sku,s.supplier_id::text,s.name,r.rule,r.title,r.priority,r.evidence,r.formula,r.impact_mxn,r.action,true
    from products p join settings s on s.product_id=p.id
    cross join lateral (select p.net_units/v_days*s.lead_days projected) x
    cross join lateral (values
      ('shortage','Riesgo proyectado de agotamiento',1,
        round(x.projected-p.stock,2)::text||' unidades de faltante durante '||s.lead_days||' días',
        'Demanda neta promedio × plazo − stock actual',null::numeric,'Verificar tránsito y confirmar plazo con el proveedor.',x.projected>p.stock),
      ('reorder','Reposición por demanda y plazo',1,
        round(x.projected+s.safety_units-p.stock,2)::text||' unidades sugeridas',
        'Demanda neta promedio × plazo + stock de seguridad − stock actual',null::numeric,
        'Validar existencias, tránsito y política de compra.',x.projected+s.safety_units>p.stock),
      ('excess','Inventario excedente',2,
        round(p.stock-x.projected-s.safety_units,2)::text||' unidades sobre el punto de reposición',
        'Stock actual − demanda neta promedio × plazo − stock de seguridad',
        round((p.stock-x.projected-s.safety_units)*p.average_cost,2),'Revisar cobertura y órdenes abiertas antes de reponer.',p.stock>x.projected+s.safety_units)
    ) r(rule,title,priority,evidence,formula,impact_mxn,action,triggered)
    where p.net_units>0 and r.triggered
  ), paged as (
    select * from findings order by priority,sku,id,supplier_id,rule
    limit nullif(p_size,0) offset ((p_page-1)*p_size)
  )
  select jsonb_build_object('total',(select count(*) from findings),
    'rows',coalesce((select jsonb_agg(to_jsonb(paged) order by priority,sku,id,supplier_id,rule) from paged),'[]'::jsonb))
 );
end;
$$;
create or replace function public.rpc_inventory_movements(p_product uuid,p_from date,p_to date,p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_start timestamptz; v_end timestamptz;
begin
  if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
    raise exception 'Administrative inventory only' using errcode='42501';
  end if;
  if p_product is null or p_from is null or p_to is null or p_to-p_from not between 0 and 366
     or p_to>(now() at time zone 'America/Mexico_City')::date or p_page is null or p_page not between 0 and 100000 then
    raise exception 'Invalid movement query' using errcode='22023';
  end if;
  v_start:=p_from::timestamp at time zone 'America/Mexico_City';
  v_end:=(p_to+1)::timestamp at time zone 'America/Mexico_City';
  return (
    with page_rows as (
      select m.id,m.kind,m.created_at,m.quantity::text quantity,m.unit_cost::text unit_cost,
        case when m.kind in ('waste','damage') and m.unit_cost is not null
             then round(abs(m.quantity)*m.unit_cost,2)::text end loss_value,
        m.note,m.reference_id,coalesce(p.display_name,m.created_by::text) actor
      from public.stock_movements m left join public.profiles p on p.id=m.created_by
      where m.product_id=p_product and m.created_at>=v_start and m.created_at<v_end
      order by m.created_at desc,m.id desc limit (case when p_page>0 then 51 end) offset (greatest(p_page-1,0)*50)
    )
    select jsonb_build_object('has_next',(select p_page>0 and count(*)>50 from page_rows),
       'rows',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc)
         from (select * from page_rows order by created_at desc,id desc limit (case when p_page>0 then 50 end)) x),'[]'::jsonb))
  );
end;
$$;
create or replace function public.rpc_supplier_cost_insights(p_from date,p_to date,p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_start timestamptz; v_end timestamptz;
begin
 if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
   raise exception 'Administrative insights only' using errcode='42501';
 end if;
 if p_from is null or p_to is null or p_to-p_from not between 0 and 3653
    or p_to>(now() at time zone 'America/Mexico_City')::date or p_page is null or p_page not between 0 and 100000 then
   raise exception 'Invalid supplier insights query' using errcode='22023';
 end if;
 v_start:=p_from::timestamp at time zone 'America/Mexico_City';
 v_end:=(p_to+1)::timestamp at time zone 'America/Mexico_City';
 return (
   with grouped as (
    select p.id,p.supplier_id,i.product_id,p.created_at,sum(i.quantity) quantity,
           sum(i.line_total)/nullif(sum(i.quantity),0) unit_cost
    from public.purchase_orders p join public.purchase_items i on i.purchase_id=p.id
    where p.status='received' and p.created_at<v_end and p.supplier_id is not null
    group by p.id,p.supplier_id,i.product_id,p.created_at
   ), ranked as (
    select g.*,row_number() over(partition by supplier_id,product_id order by created_at desc,id desc) seq
    from grouped g
   ), findings as (
    select fresh.id,fresh.product_id,p.sku,s.name supplier,
      fresh.created_at::text observed_at,prior.created_at::text prior_at,
      round(fresh.unit_cost,4)::text latest_cost,round(prior.unit_cost,4)::text prior_cost,
      round((fresh.unit_cost/prior.unit_cost-1)*100,2)::text increase_pct,
      round((fresh.unit_cost-prior.unit_cost)*fresh.quantity,2)::text impact
    from ranked fresh join ranked prior on prior.product_id=fresh.product_id and prior.supplier_id=fresh.supplier_id and prior.seq=2
    join public.products p on p.id=fresh.product_id join public.suppliers s on s.id=fresh.supplier_id
    where fresh.seq=1 and fresh.created_at>=v_start and prior.unit_cost>0 and fresh.unit_cost>prior.unit_cost
   )
   select jsonb_build_object('total',(select count(*) from findings),
     'rows',coalesce((select jsonb_agg(to_jsonb(x) order by x.impact::numeric desc,x.id,x.product_id) from (
       select * from findings order by findings.impact::numeric desc,findings.id,findings.product_id
       limit (case when p_page>0 then 50 end) offset (greatest(p_page-1,0)*50)
     ) x),'[]'::jsonb))
 );
end;
$$;

create or replace function private.commercial_analytics(
 p_from date,p_to date,p_grain text,p_sku text,
 p_kind text,p_payment text,
 p_category text, p_supplier uuid,
 p_seller uuid, p_product uuid, p_status text,p_export_products boolean
) returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,private,pg_temp as $$
declare
 v_start timestamptz;
 v_end timestamptz;
 v_result jsonb;
begin
 if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
   raise exception 'Administrative analytics only' using errcode='42501';
 end if;
 if p_from is null or p_to is null or p_from>p_to
    or p_to>(now() at time zone 'America/Mexico_City')::date
    or p_to-p_from>3653 or p_grain is null or p_grain not in ('hour','day','week','month','year')
    or (p_grain='hour' and p_to-p_from>30) or (p_grain='day' and p_to-p_from>366)
    or (p_kind is not null and p_kind not in ('merchandise','service'))
    or (p_payment is not null and p_payment not in ('cash','card','transfer'))
    or length(p_sku)>160 or length(p_category)>160
    or (p_status is not null and p_status not in ('completed','cancelled','refunded')) then
   raise exception 'Invalid analytics filters' using errcode='22023';
 end if;
 v_start:=p_from::timestamp at time zone 'America/Mexico_City';
 v_end:=(p_to+1)::timestamp at time zone 'America/Mexico_City';
 with events as (
   select s.id sale_id,i.product_id,s.cashier_id,i.description,i.service_id,s.payment_method,s.created_at event_at,
     'sale'::text kind,i.quantity units,i.line_total revenue,i.discount,
     i.quantity*i.unit_cost cost,(i.product_id is null and not i.service_cost_known) unknown_cost
   from public.sales s join public.sale_items i on i.sale_id=s.id
   where (p_seller is null or s.cashier_id=p_seller)
     and (p_status is null or s.status=p_status)
     and s.created_at>=v_start and s.created_at<v_end
   union all
   select s.id,i.product_id,s.cashier_id,i.description,i.service_id,s.payment_method,r.created_at,'refund',-ri.quantity,-ri.refund_amount,0::numeric,
     case when i.product_id is not null then -ri.quantity*i.unit_cost else 0 end,
     (i.product_id is null and not i.service_cost_known)
   from public.returns r join public.return_items ri on ri.return_id=r.id
   join public.sale_items i on i.id=ri.sale_item_id join public.sales s on s.id=r.sale_id
   where (p_seller is null or s.cashier_id=p_seller)
     and (p_status is null or s.status=p_status)
     and r.created_at>=v_start and r.created_at<v_end
   union all
   select s.id,i.product_id,s.cashier_id,i.description,i.service_id,s.payment_method,s.cancelled_at,'cancel',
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
     and (p_seller is null or s.cashier_id=p_seller)
     and (p_status is null or s.status=p_status)
     and s.cancelled_at>=v_start and s.cancelled_at<v_end
 ), filtered as materialized (
   select e.*,p.sku,p.name label,coalesce(c.name,case when e.product_id is null then 'Servicios' else 'Sin categoría' end) category
   from events e left join public.products p on p.id=e.product_id
   left join public.categories c on c.id=p.category_id
   where (p_sku is null or p.sku=p_sku)
     and (p_kind is null or p_kind=case when e.product_id is null then 'service' else 'merchandise' end)
     and (p_payment is null or e.payment_method=p_payment)
     and (p_category is null or c.name=p_category)
     and (p_supplier is null or p.supplier_id=p_supplier)
     and (p_product is null or e.product_id=p_product)
 ), totals as (
   select coalesce(sum(revenue) filter(where kind='sale'),0) gross,
     coalesce(-sum(revenue) filter(where kind='cancel'),0) cancellations,
     coalesce(-sum(revenue) filter(where kind='refund'),0) refunds,
     coalesce(sum(revenue),0) net,coalesce(sum(discount),0) discounts,
     count(distinct sale_id) filter(where kind='sale') transactions,
     count(*) filter(where unknown_cost) unknown_events,
     coalesce(sum(revenue) filter(where product_id is not null),0) merchandise,
     coalesce(sum(revenue) filter(where product_id is null),0) services,coalesce(sum(cost),0) cost
   from filtered
 ), series as (
   select date_trunc(p_grain,event_at at time zone 'America/Mexico_City') bucket,
     sum(revenue) net,coalesce(sum(revenue) filter(where kind='sale'),0) gross
   from filtered group by 1
 ), ranked as (
   select product_id,sku,label,category,sum(revenue) revenue,sum(units) units,sum(cost) direct_cost,round(sum(revenue-cost),2) profit
   from filtered where product_id is not null group by product_id,sku,label,category
 ), rank_rows as (
   select product_id,sku,label,revenue::text revenue,units::text units,profit::text profit from ranked
 ), category_rows as (
   select category,sum(revenue)::text revenue,
      case when not bool_or(unknown_cost) then round(sum(revenue-cost),2)::text end profit,
      case when not bool_or(unknown_cost) and sum(revenue)>0 then round(100*sum(revenue-cost)/sum(revenue),2)::text end margin
    from filtered group by category
 ), seller_rows as (
    select f.cashier_id,coalesce(nullif(p.display_name,''),f.cashier_id::text) label,
      sum(f.revenue) revenue,count(distinct f.sale_id) filter(where f.kind='sale') transactions
    from filtered f left join public.profiles p on p.id=f.cashier_id group by f.cashier_id,p.display_name
 ), accumulated as (
    select series.*,sum(net) over(order by bucket rows unbounded preceding) cumulative from series
 ), service_rows as (
    select service_id,
      case when service_id is null then min(description)
           else (array_agg(description order by event_at desc,sale_id desc))[1] end description,
      sum(revenue)::text revenue,
      count(*) filter(where unknown_cost) unknown_events,
      case when not bool_or(unknown_cost) then round(sum(cost),2)::text end cost,
      case when not bool_or(unknown_cost) then round(sum(revenue-cost),2)::text end profit
    from filtered where product_id is null group by service_id,case when service_id is null then description end,case when service_id is null then description else null end
 ), payment_rows as (
   select payment_method,sum(revenue)::text revenue from filtered group by payment_method
 )
 select case when p_export_products then coalesce((select jsonb_agg(jsonb_build_object(
      'product_id',product_id,'sku',sku,'label',label,'category',category,'revenue',revenue::text,
      'units',units::text,'cost',direct_cost::text,'profit',profit::text,
      'margin',case when revenue>0 then round(100*(revenue-direct_cost)/revenue,2)::text end
    ) order by sku,product_id) from ranked),'[]'::jsonb) else jsonb_build_object(
   'from_date',p_from,'to_date',p_to,'grain',p_grain,'timezone','America/Mexico_City',
   'gross_sales',t.gross::text,'cancellations',t.cancellations::text,'refunds',t.refunds::text,
   'net_sales',t.net::text,'discounts',t.discounts::text,'transactions',t.transactions,
   'average_ticket',case when t.transactions=0 then null else round(t.net/t.transactions,2)::text end,
   'merchandise',t.merchandise::text,'services',t.services::text,'unknown_cost_events',t.unknown_events,
   'cost',case when t.unknown_events=0 then round(t.cost,2)::text else null end,
   'gross_profit',case when t.unknown_events=0 then round(t.net-t.cost,2)::text else null end,
   'series',coalesce((select jsonb_agg(jsonb_build_object('bucket',to_char(bucket,'YYYY-MM-DD HH24:MI'),
      'net',net::text,'gross',gross::text,'cumulative',cumulative::text) order by bucket) from accumulated),'[]'::jsonb),
   'top_revenue',coalesce((select jsonb_agg(to_jsonb(x) order by x.revenue::numeric desc,x.product_id) from
      (select * from rank_rows order by rank_rows.revenue::numeric desc,product_id limit 20) x),'[]'::jsonb),
   'top_units',coalesce((select jsonb_agg(to_jsonb(x) order by x.units::numeric desc,x.product_id) from
      (select * from rank_rows order by rank_rows.units::numeric desc,product_id limit 20) x),'[]'::jsonb),
   'top_profit',coalesce((select jsonb_agg(to_jsonb(x) order by x.profit::numeric desc,x.product_id) from
      (select * from rank_rows order by rank_rows.profit::numeric desc,product_id limit 20) x),'[]'::jsonb),
   'least_units',coalesce((select jsonb_agg(to_jsonb(x) order by x.units::numeric,x.product_id) from
      (select * from rank_rows order by rank_rows.units::numeric,product_id limit 20) x),'[]'::jsonb),
   'sellers',coalesce((select jsonb_agg(jsonb_build_object('id',x.cashier_id,'label',x.label,'revenue',x.revenue::text,'transactions',x.transactions) order by x.revenue desc,x.cashier_id) from (select * from seller_rows order by revenue desc,cashier_id limit 20) x),'[]'::jsonb),
   'service_profitability',coalesce((select jsonb_agg(to_jsonb(x) order by x.description) from service_rows x),'[]'::jsonb),
   'categories',coalesce((select jsonb_agg(to_jsonb(x) order by category) from category_rows x),'[]'::jsonb),
   'payments',coalesce((select jsonb_agg(to_jsonb(x) order by payment_method) from payment_rows x),'[]'::jsonb)
 ) end into v_result from totals t;
 return v_result;
end;
$$;
revoke all on function private.commercial_analytics(date,date,text,text,text,text,text,uuid,uuid,uuid,text,boolean) from public,anon,authenticated;
create or replace function public.rpc_commercial_analytics_v5(
 p_from date,p_to date,p_grain text default 'day',p_sku text default null,
 p_kind text default null,p_payment text default null,
 p_category text default null, p_supplier uuid default null,
 p_seller uuid default null, p_product uuid default null, p_status text default null
) returns jsonb
language sql stable security definer set search_path=pg_catalog,public,private,pg_temp as $$
 select private.commercial_analytics(p_from,p_to,p_grain,p_sku,p_kind,p_payment,p_category,p_supplier,p_seller,p_product,p_status,false);
$$;
revoke all on function public.rpc_commercial_analytics_v5(date,date,text,text,text,text,text,uuid,uuid,uuid,text) from public,anon;
grant execute on function public.rpc_commercial_analytics_v5(date,date,text,text,text,text,text,uuid,uuid,uuid,text) to authenticated;
create or replace function public.rpc_product_profit_export(
 p_from date,p_to date,p_grain text default 'day',p_sku text default null,
 p_kind text default null,p_payment text default null,
 p_category text default null, p_supplier uuid default null,
 p_seller uuid default null, p_product uuid default null, p_status text default null
) returns jsonb
language sql stable security definer set search_path=pg_catalog,public,private,pg_temp as $$
 select private.commercial_analytics(p_from,p_to,p_grain,p_sku,p_kind,p_payment,p_category,p_supplier,p_seller,p_product,p_status,true);
$$;
revoke all on function public.rpc_product_profit_export(date,date,text,text,text,text,text,uuid,uuid,uuid,text) from public,anon;
grant execute on function public.rpc_product_profit_export(date,date,text,text,text,text,text,uuid,uuid,uuid,text) to authenticated;
-- Fixed query specifications. Caller input is passed only as bound values.
create function public.rpc_report_export(p_module text,p_from date default null,p_to date default null,
 p_method text default null,p_category text default null,p_query text default null)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
declare
 v_spec text[];
 v_filter text:='true';
 v_result jsonb;
 v_start timestamptz:=p_from::timestamp at time zone 'America/Mexico_City';
 v_end timestamptz:=(p_to+1)::timestamp at time zone 'America/Mexico_City';
 v_kind public.financial_entry_kind;
begin
 if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
   raise exception 'Administrative export only' using errcode='42501';
 end if;
 if p_from>p_to or length(p_query)>80 or length(p_category)>80
    or (p_method is not null and p_method not in ('cash','card','transfer')) then
   raise exception 'Invalid export filters' using errcode='22023';
 end if;
 v_spec:=case p_module
  when 'inventory' then array['products','id,sku,name,stock,min_stock,sale_price,unit']
  when 'purchases' then array['purchase_orders','id,reference,created_at,status,payment_method,subtotal','created_at']
  when 'sales' then array['sales','id,created_at,status,payment_method,total','created_at']
  when 'cash' then array['cash_sessions','id,opened_at,closed_at,opening_amount,expected_amount,counted_amount','opened_at']
  when 'purchase-lines' then array['export_purchase_lines','*','created_at']
  when 'sale-lines' then array['export_sale_lines','*','created_at']
  when 'refund-lines' then array['export_refund_lines','*','created_at']
  when 'cancellations' then array['export_cancellation_totals','*','created_at']
 end;
 if p_module='inventory' then
   v_filter:='is_active and ($6 is null or strpos(lower(sku),lower($6))>0)';
 elsif v_spec[3] is not null then
   v_filter:=format('($1 is null or %1$I >= $1) and ($2 is null or %1$I < $2)',v_spec[3]);
   if p_module<>'cash' then v_filter:=v_filter||' and ($5 is null or payment_method=$5)'; end if;
 elsif p_module in ('income','expenses','investments','capital') then
   v_spec:=array['financial_entry_history','id,occurred_on,kind,category,description,amount,original_amount,payment_method,reference,correction_reason'];
   v_kind:=(case p_module when 'income' then 'other_income' when 'expenses' then 'operating_expense'
       when 'investments' then 'equipment_investment' end)::public.financial_entry_kind;
   v_filter:='(($8 is not null and kind=$8) or ($8 is null and kind in (''capital_contribution'',''owner_withdrawal'')))
      and ($3 is null or occurred_on >= $3) and ($4 is null or occurred_on <= $4)
      and ($5 is null or payment_method = $5) and ($7 is null or category = $7)
      and ($6 is null or strpos(lower(category),lower($6))>0
       or strpos(lower(description),lower($6))>0 or strpos(lower(reference),lower($6))>0)';
 else
   raise exception 'Invalid export module' using errcode='22023';
 end if;
 execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id),''[]''::jsonb)
                 from (select %s from public.%I where %s) x',v_spec[2],v_spec[1],v_filter)
 into v_result using v_start,v_end,p_from,p_to,p_method,p_query,p_category,v_kind;
 return v_result;
end;
$$;
revoke all on function public.rpc_report_export(text,date,date,text,text,text) from public,anon;
grant execute on function public.rpc_report_export(text,date,date,text,text,text) to authenticated;

create function public.rpc_goal_export(p_month date,p_findings boolean)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
declare v_result jsonb; v_end date:=(p_month+interval '1 month -1 day')::date;
begin
 if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
   raise exception 'Administrative export only' using errcode='42501';
 end if;
 if p_month is null or extract(day from p_month)<>1 or p_findings is null
    or (p_findings and v_end >= (now() at time zone 'America/Mexico_City')::date) then
   raise exception 'Invalid export month' using errcode='22023';
 end if;
 if p_findings then
   return jsonb_build_object('goals',(select to_jsonb(x) from (
      select sales_goal,profit_goal,margin_goal from public.monthly_goal_history where month=p_month order by id desc limit 1
   ) x),'actual',public.rpc_financial_summary(p_month,v_end));
 end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc),'[]'::jsonb) into v_result
 from (select id,sales_goal,profit_goal,margin_goal,reason,recorded_by,recorded_at
       from public.monthly_goal_history where month=p_month) x;
 return v_result;
end;
$$;
revoke all on function public.rpc_goal_export(date,boolean) from public,anon;
grant execute on function public.rpc_goal_export(date,boolean) to authenticated;
-- Current and comparison periods share the statement snapshot.
create function public.rpc_financial_export_comparison(p_from date,p_to date)
returns jsonb language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select jsonb_build_object('current',public.rpc_financial_summary(p_from,p_to),
   'prior',public.rpc_financial_summary(p_from-(p_to-p_from+1),p_from-1));
$$;
revoke all on function public.rpc_financial_export_comparison(date,date) from public,anon;
grant execute on function public.rpc_financial_export_comparison(date,date) to authenticated;

create function public.rpc_commercial_export_comparison(
 p_from date,p_to date,p_grain text default 'day',p_sku text default null,
 p_kind text default null,p_payment text default null,p_category text default null,p_supplier uuid default null,
 p_seller uuid default null,p_product uuid default null,p_status text default null)
returns jsonb language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select jsonb_build_object(
  'current',public.rpc_commercial_analytics_v5(p_from,p_to,p_grain,p_sku,p_kind,p_payment,p_category,p_supplier,p_seller,p_product,p_status),
  'prior',public.rpc_commercial_analytics_v5(p_from-(p_to-p_from+1),p_from-1,p_grain,p_sku,p_kind,p_payment,p_category,p_supplier,p_seller,p_product,p_status)
 );
$$;
revoke all on function public.rpc_commercial_export_comparison(date,date,text,text,text,text,text,uuid,uuid,uuid,text) from public,anon;
grant execute on function public.rpc_commercial_export_comparison(date,date,text,text,text,text,text,uuid,uuid,uuid,text) to authenticated;
commit;
