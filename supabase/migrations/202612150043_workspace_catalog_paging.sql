begin;

create function public.rpc_workspace_catalog(
  p_query text default '', p_category uuid default null,
  p_active_only boolean default true, p_page integer default 0
) returns jsonb
language plpgsql stable security invoker
set search_path=pg_catalog, public, pg_temp
as $$
declare
  v_query text := lower(btrim(coalesce(p_query,'')));
  v_result jsonb;
begin
  if not coalesce(public.is_active_business_account(),false) then
    raise exception 'Active commercial account required' using errcode='42501';
  end if;
  if length(v_query)>120 or p_page is null or p_page not between 0 and 100000
     or p_active_only is null then
    raise exception 'Invalid catalog filters' using errcode='22023';
  end if;
  with matching as materialized (
    select id, sku, name
    from public.products
    where (is_active or not p_active_only)
      and (p_category is null or category_id=p_category)
      and (v_query='' or strpos(lower(sku),v_query)>0 or strpos(lower(name),v_query)>0)
  ), counts as (
    select count(*) as total,least(p_page,greatest(0,(count(*)-1)/30)) as page
    from matching
  ), selected as (
    select id from matching order by name,sku,id
    limit 30 offset (select page*30 from counts)
  ), items as (
    select p.id,p.sku,p.name,p.stock,p.sale_price,p.min_stock,p.unit,p.is_active,
      p.is_favorite,p.image_url,p.category_id,p.supplier_id
    from selected s join public.products p using (id)
  )
  select jsonb_build_object('total',c.total,'page',c.page,'items',coalesce(
    (select jsonb_agg(to_jsonb(i) order by i.name,i.sku,i.id) from items i),'[]'::jsonb))
  into v_result from counts c;

  return v_result;
end;
$$;

revoke all on function public.rpc_workspace_catalog(text,uuid,boolean,integer) from public,anon;
grant execute on function public.rpc_workspace_catalog(text,uuid,boolean,integer) to authenticated;
commit;
