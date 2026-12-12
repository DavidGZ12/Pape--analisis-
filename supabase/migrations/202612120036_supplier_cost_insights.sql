begin;
create index if not exists purchase_items_product_purchase_idx on public.purchase_items(product_id,purchase_id);
create function public.rpc_supplier_cost_insights(p_from date,p_to date,p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_start timestamptz; v_end timestamptz;
begin
 if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
   raise exception 'Administrative insights only' using errcode='42501';
 end if;
 if p_from is null or p_to is null or p_to-p_from not between 0 and 3653
    or p_to>(now() at time zone 'America/Mexico_City')::date or p_page is null or p_page not between 1 and 100000 then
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
       limit 50 offset ((p_page-1)*50)
     ) x),'[]'::jsonb))
 );
end;
$$;
revoke all on function public.rpc_supplier_cost_insights(date,date,integer) from public,anon;
grant execute on function public.rpc_supplier_cost_insights(date,date,integer) to authenticated;
commit;
