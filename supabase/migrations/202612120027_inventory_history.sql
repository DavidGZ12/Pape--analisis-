begin;
create table public.inventory_valuation_history(
  id bigint generated always as identity primary key,
  product_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  stock numeric not null,
  unit_cost numeric,
  sale_price numeric not null
);
create index inventory_valuation_product_time on public.inventory_valuation_history(product_id,recorded_at desc,id desc);
alter table public.inventory_valuation_history enable row level security;
revoke all on public.inventory_valuation_history from public,anon,authenticated;

create function public.capture_inventory_valuation()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_product uuid;
begin
  if tg_table_name='products' then
    v_product:=new.id;
  elsif tg_op='DELETE' then
    v_product:=old.product_id;
  else
    v_product:=new.product_id;
  end if;
  insert into public.inventory_valuation_history(product_id,stock,unit_cost,sale_price)
  select p.id,p.stock,c.average_cost,p.sale_price
  from public.products p left join public.product_costs c on c.product_id=p.id
  where p.id=v_product;
  return null;
end;
$$;
revoke all on function public.capture_inventory_valuation() from public,anon,authenticated;
lock table public.products,public.product_costs in share row exclusive mode;
create trigger track_inventory_product after insert or update of stock,sale_price on public.products
for each row execute function public.capture_inventory_valuation();
create trigger track_inventory_cost after insert or update of average_cost or delete on public.product_costs
for each row execute function public.capture_inventory_valuation();
insert into public.inventory_valuation_history(product_id,stock,unit_cost,sale_price)
select p.id,p.stock,c.average_cost,p.sale_price
from public.products p left join public.product_costs c on c.product_id=p.id;

create function public.rpc_inventory_valuation(p_product uuid,p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
begin
  if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
    raise exception 'Administrative analytics only' using errcode='42501';
  end if;
  if p_product is null or p_from is null or p_to is null or p_to-p_from not between 0 and 366
     or p_to>(now() at time zone 'America/Mexico_City')::date then
    raise exception 'Invalid valuation period' using errcode='22023';
  end if;
  return (
    with days as (
      select p_from+n as closing_date from generate_series(0,p_to-p_from) n
    ), closes as (
      select d.closing_date,h.stock,h.unit_cost,h.sale_price,h.recorded_at,
        case when h.stock=0 then 0 else h.stock*h.unit_cost end valuation
      from days d left join lateral (
        select a.stock,a.unit_cost,a.sale_price,a.recorded_at
        from public.inventory_valuation_history a
        where a.product_id=p_product
          and a.recorded_at<((d.closing_date+1)::timestamp at time zone 'America/Mexico_City')
        order by a.recorded_at desc,a.id desc limit 1
      ) h on true
    ), coverage as (
      select exists(select 1 from public.inventory_valuation_history
        where product_id=p_product and recorded_at<=(p_from::timestamp at time zone 'America/Mexico_City')) complete
    )
    select jsonb_build_object(
      'average_value',case when p_to<(now() at time zone 'America/Mexico_City')::date
                            and (select complete from coverage)
                            and count(valuation)=count(*) then avg(valuation)::text end,
      'days',jsonb_agg(jsonb_build_object('day',closing_date,'stock',stock::text,'cost',unit_cost::text,
        'price',sale_price::text,'value',round(valuation,2)::text) order by closing_date desc)
    ) from closes
  );
end;
$$;
revoke all on function public.rpc_inventory_valuation(uuid,date,date) from public,anon;
grant execute on function public.rpc_inventory_valuation(uuid,date,date) to authenticated;
commit;
