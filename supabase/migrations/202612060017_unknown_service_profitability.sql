-- Phase 5.3.2.1 corrective migration: never report realized profitability
-- while any service line in the requested period lacks a direct-cost snapshot.
begin;
create or replace function public.rpc_financial_summary(p_from date,p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_sales numeric(38,2);
  v_cancelled numeric(38,2);
  v_refunds numeric(38,2);
  v_sold_cost numeric(38,2);
  v_cancelled_goods_cost numeric(38,2);
  v_returned_goods_cost numeric(38,2);
  v_expenses numeric(38,2);
  v_other_income numeric(38,2);
  v_equipment numeric(38,2);
  v_capital numeric(38,2);
  v_withdrawals numeric(38,2);
  v_inventory_purchases numeric(38,2);
  v_inventory_cost numeric(38,2);
  v_inventory_sale_value numeric(38,2);
  v_sale_count bigint;
  v_return_count bigint;
  v_unknown_service_cost_lines bigint;
  v_net_sales numeric(38,2);
  v_cogs numeric(38,2);
  v_gross_profit numeric(38,2);
  v_net_profit numeric(38,2);
  v_net_flow numeric(38,2);
  v_today date := (now() at time zone 'America/Mexico_City')::date;
begin
  if not coalesce(public.is_owner_or_admin(),false) then
    raise exception 'Only an owner or administrator may view financial reports' using errcode='42501';
  end if;
  if p_from is null or p_to is null or p_from>p_to or p_to>v_today or (p_to-p_from)>36524 then
    raise exception 'Invalid reporting period' using errcode='22023';
  end if;

  select coalesce(sum(s.total),0),count(*)
    into v_sales,v_sale_count
    from public.sales s
   where (s.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;

  select coalesce(sum(s.total),0)
    into v_cancelled
    from public.sales s
   where s.status='cancelled'
     and s.cancelled_at is not null
     and (s.cancelled_at at time zone 'America/Mexico_City')::date between p_from and p_to;

  select coalesce(sum(r.amount),0),count(*)
    into v_refunds,v_return_count
    from public.returns r
   where (r.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;

  select coalesce(sum(i.quantity*i.unit_cost),0)
    into v_sold_cost
    from public.sale_items i join public.sales s on s.id=i.sale_id
   where (s.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;

  select coalesce(sum(i.quantity*i.unit_cost),0)
    into v_cancelled_goods_cost
    from public.sale_items i join public.sales s on s.id=i.sale_id
   where i.product_id is not null
     and s.status='cancelled' and s.cancelled_at is not null
     and (s.cancelled_at at time zone 'America/Mexico_City')::date between p_from and p_to;

  select coalesce(sum(ri.quantity*i.unit_cost),0)
    into v_returned_goods_cost
    from public.return_items ri
    join public.returns r on r.id=ri.return_id
    join public.sale_items i on i.id=ri.sale_item_id
   where i.product_id is not null
     and (r.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;

  select coalesce(sum(e.amount) filter(where e.kind='operating_expense'),0),
         coalesce(sum(e.amount) filter(where e.kind='other_income'),0),
         coalesce(sum(e.amount) filter(where e.kind='equipment_investment'),0),
         coalesce(sum(e.amount) filter(where e.kind='capital_contribution'),0),
         coalesce(sum(e.amount) filter(where e.kind='owner_withdrawal'),0)
    into v_expenses,v_other_income,v_equipment,v_capital,v_withdrawals
    from public.financial_entries_effective e
   where e.occurred_on between p_from and p_to;

  select coalesce(sum(p.subtotal),0)
    into v_inventory_purchases
    from public.purchase_orders p
   where p.status='received'
     and (p.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;

  select coalesce(round(sum(p.stock*c.average_cost),2),0),
         coalesce(round(sum(p.stock*p.sale_price),2),0)
    into v_inventory_cost,v_inventory_sale_value
    from public.products p join public.product_costs c on c.product_id=p.id
   where p.stock>0;

  select count(*)
    into v_unknown_service_cost_lines
    from public.sale_items i join public.sales s on s.id=i.sale_id
   where i.product_id is null and not i.service_cost_known
     and (s.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;

  v_net_sales := round(v_sales-v_cancelled-v_refunds,2);
  -- Returned/cancelled merchandise reverses its frozen cost. Service inputs are
  -- already consumed, so their historical direct cost remains in COGS.
  v_cogs := round(v_sold_cost-v_cancelled_goods_cost-v_returned_goods_cost,2);
  v_gross_profit := round(v_net_sales-v_cogs,2);
  v_net_profit := round(v_gross_profit-v_expenses+v_other_income,2);
  v_net_flow := round(v_net_sales+v_other_income+v_capital-v_expenses-v_inventory_purchases-v_equipment-v_withdrawals,2);

  return jsonb_build_object(
    'from_date',p_from,'to_date',p_to,
    'gross_sales',round(v_sales,2),'cancellations',round(v_cancelled,2),'refunds',round(v_refunds,2),
    'net_sales',v_net_sales,'transactions',v_sale_count,'returns',v_return_count,
    'average_ticket',case when v_sale_count=0 then 0 else round(v_net_sales/v_sale_count,2) end,
    'cost_of_goods_sold',case when v_unknown_service_cost_lines>0 then null else v_cogs end,
    'gross_profit',case when v_unknown_service_cost_lines>0 then null else v_gross_profit end,
    'gross_margin_percent',case when v_unknown_service_cost_lines>0 then null when v_net_sales=0 then 0 else round(v_gross_profit/v_net_sales*100,2) end,
    'operating_expenses',round(v_expenses,2),'other_income',round(v_other_income,2),
    'net_administrative_profit',case when v_unknown_service_cost_lines>0 then null else v_net_profit end,
    'net_margin_percent',case when v_unknown_service_cost_lines>0 then null when v_net_sales=0 then 0 else round(v_net_profit/v_net_sales*100,2) end,
    'inventory_purchases',round(v_inventory_purchases,2),'equipment_investment',round(v_equipment,2),
    'capital_contributions',round(v_capital,2),'owner_withdrawals',round(v_withdrawals,2),
    'net_cash_flow',v_net_flow,
    'inventory_cost_current',v_inventory_cost,'inventory_sale_value_current',v_inventory_sale_value,
    'inventory_potential_profit_current',round(v_inventory_sale_value-v_inventory_cost,2),
    'unknown_service_cost_lines',v_unknown_service_cost_lines,
    'timezone','America/Mexico_City'
  );
end;
$$;

revoke all on function public.rpc_financial_summary(date,date) from public,anon;
grant execute on function public.rpc_financial_summary(date,date) to authenticated;
commit;
