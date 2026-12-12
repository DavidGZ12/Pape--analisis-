begin;
revoke execute on function public.rpc_save_monthly_goal(date,numeric,numeric,numeric,text)
from public,anon,authenticated,service_role;

create function public.rpc_inventory_movements(p_product uuid,p_from date,p_to date,p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_start timestamptz; v_end timestamptz;
begin
  if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
    raise exception 'Administrative inventory only' using errcode='42501';
  end if;
  if p_product is null or p_from is null or p_to is null or p_to-p_from not between 0 and 366
     or p_to>(now() at time zone 'America/Mexico_City')::date or p_page is null or p_page not between 1 and 100000 then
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
      order by m.created_at desc,m.id desc limit 51 offset ((p_page-1)*50)
    )
    select jsonb_build_object('has_next',(select count(*)>50 from page_rows),
       'rows',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc)
         from (select * from page_rows order by created_at desc,id desc limit 50) x),'[]'::jsonb))
  );
end;
$$;
revoke all on function public.rpc_inventory_movements(uuid,date,date,integer) from public,anon;
grant execute on function public.rpc_inventory_movements(uuid,date,date,integer) to authenticated;
commit;
