begin;

create function public.rpc_pos_catalog(
  p_query text default '', p_category uuid default null,
  p_favorites boolean default false, p_page integer default 0
) returns jsonb
language plpgsql stable security invoker
set search_path=pg_catalog, public, pg_temp
as $$
declare
  v_query text:=lower(btrim(coalesce(p_query,'')));
  v_result jsonb;
begin
  if not coalesce(public.is_active_business_account(),false) then
    raise exception 'Active commercial account required' using errcode='42501';
  end if;
  if length(v_query)>120 or p_page is null or p_page not between 0 and 100000
     or p_favorites is null then
    raise exception 'Invalid catalog filters' using errcode='22023';
  end if;

  with matches as materialized (
    select id,sku,name,stock,sale_price,category_id,image_url,is_favorite
    from public.products
    where is_active
      and (p_category is null or category_id=p_category)
      and (not p_favorites or is_favorite)
      and (v_query='' or strpos(lower(name),v_query)>0 or strpos(lower(sku),v_query)>0)
  ), totals as (
    select count(*) as total,least(p_page,greatest(0,(count(*)-1)/30)) as page
    from matches
  ), items as (
    select * from matches order by is_favorite desc,name,sku,id
      limit 30 offset (select page*30 from totals)
  )
  select jsonb_build_object('total',t.total,'page',t.page,'items',coalesce(
    (select jsonb_agg(to_jsonb(i) order by i.is_favorite desc,i.name,i.sku,i.id) from items i),'[]'::jsonb))
  into v_result from totals t;
  return v_result;
end;
$$;
revoke all on function public.rpc_pos_catalog(text,uuid,boolean,integer) from public,anon;
grant execute on function public.rpc_pos_catalog(text,uuid,boolean,integer) to authenticated;
commit;
