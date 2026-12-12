begin;
create index if not exists plb_stock_movements_product_date
  on public.stock_movements(product_id, created_at);

create function public.rpc_executive_inventory(p_from date, p_to date)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if not coalesce(public.is_active_business_account(), false)
     or not coalesce(public.is_owner_or_admin(), false) then
    raise exception 'Administrative dashboard only' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to
     or p_to > (now() at time zone 'America/Mexico_City')::date
     or p_to - p_from > 3653 then
    raise exception 'Invalid dashboard period' using errcode = '22023';
  end if;
  return (
    select jsonb_build_object(
      'low_stock', count(*) filter (where p.stock <= p.min_stock),
      'without_movement', count(*) filter (
        where p.stock > 0 and not exists (
          select 1 from public.stock_movements m
          where m.product_id = p.id
            and m.created_at >= (p_from::timestamp at time zone 'America/Mexico_City')
            and m.created_at < ((p_to + 1)::timestamp at time zone 'America/Mexico_City')
        )
      )
    )
    from public.products p
    where p.is_active
  );
end;
$$;
revoke all on function public.rpc_executive_inventory(date,date) from public, anon;
grant execute on function public.rpc_executive_inventory(date,date) to authenticated;
commit;
