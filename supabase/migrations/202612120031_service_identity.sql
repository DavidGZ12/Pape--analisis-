begin;
alter table public.sale_items add column service_id uuid references public.services(id) on delete restrict;
alter table public.sale_items add constraint sale_items_service_identity_check check(service_id is null or product_id is null);
create index sale_items_service_identity on public.sale_items(service_id) where service_id is not null;
create or replace function public.rpc_create_service_sale(p_items jsonb,p_payment_method text,p_idempotency_key uuid)
returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_session uuid;v_sale uuid;v_line record;
 v_name text;v_price numeric(14,4);v_cost numeric(14,4);v_cost_known boolean;v_total numeric(14,2):=0;v_line_total numeric(14,2);
begin
 select role into v_role from public.profiles where id=v_actor;
 if v_actor is null or not coalesce(public.is_active_business_account(),false) or v_role not in ('owner','admin','seller') then raise exception 'Not authorized'; end if;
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
  insert into public.sale_items(sale_id,product_id,description,quantity,unit_price,unit_cost,discount,line_total,service_cost_known,service_id)
  values(v_sale,null,v_name,v_line.quantity,v_price,v_cost,0,v_line_total,v_cost_known,v_line.service_id);
 end loop;
 if p_payment_method='cash' and v_total>0 then insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
  values(v_session,'sale','inflow','cash',v_total,v_sale,p_idempotency_key,v_actor); end if;
 perform private.finish_idempotency('rpc_create_service_sale',p_idempotency_key,v_sale);
 perform private.audit('service_sale_created','sales',v_sale,null,jsonb_build_object('total',v_total,'payment_method',p_payment_method,'cash_session_id',v_session,'items',p_items));
 return v_sale;
end; $$;
create or replace function public.rpc_commercial_analytics_v5(
 p_from date,p_to date,p_grain text default 'day',p_sku text default null,
 p_kind text default null,p_payment text default null,
 p_category text default null, p_supplier uuid default null,
 p_seller uuid default null, p_product uuid default null, p_status text default null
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
   select product_id,sku,label,sum(revenue) revenue,sum(units) units,round(sum(revenue-cost),2) profit
   from filtered where product_id is not null group by product_id,sku,label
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
 select jsonb_build_object(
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
 ) into v_result from totals t;
 return v_result;
end;
$$;
revoke all on function public.rpc_commercial_analytics_v5(date,date,text,text,text,text,text,uuid,uuid,uuid,text) from public,anon;
grant execute on function public.rpc_commercial_analytics_v5(date,date,text,text,text,text,text,uuid,uuid,uuid,text) to authenticated;

commit;
