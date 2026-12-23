begin;

-- One DB request for recent ticket details. The existing RPC enforces
-- the active-account and per-ticket authorization for each requested ID.
create function public.rpc_recent_sale_details(p_sale_ids uuid[])
returns jsonb
language plpgsql stable security invoker
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_details jsonb;
begin
  if not coalesce(public.is_active_business_account(),false) then
    raise exception 'Active commercial account required' using errcode='42501';
  end if;
  if p_sale_ids is null or cardinality(p_sale_ids)>10 or array_position(p_sale_ids,null) is not null then
    raise exception 'Expected at most ten non-null sale IDs' using errcode='22023';
  end if;
  select coalesce(jsonb_object_agg(sale_id,lines),'{}'::jsonb)
  into v_details
  from (
    select sale_id,coalesce((
      select jsonb_agg(to_jsonb(item) order by item.sale_item_id)
      from public.rpc_sale_items_for_current_user(sale_id) item
    ),'[]'::jsonb) lines
    from (select distinct unnest(p_sale_ids) sale_id) requested
  ) grouped;
  return v_details;
end;
$$;

revoke all on function public.rpc_recent_sale_details(uuid[]) from public,anon;
grant execute on function public.rpc_recent_sale_details(uuid[]) to authenticated;
commit;
