do $$
begin
  if (select average_cost from public.product_costs where product_id='30000000-0000-0000-0000-000000000009') is distinct from 123.4567::numeric then
    raise exception 'Migration 003 did not preserve four-decimal historical cost';
  end if;
end $$;
