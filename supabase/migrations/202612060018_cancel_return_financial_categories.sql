-- Corrective, additive migration for cancellation after earlier partial returns
-- and income categorization by merchandise, service, and other-income category.
begin;

create or replace function public.rpc_cancel_sale(p_sale_id uuid,p_reason text,p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid:=auth.uid();
  v_role public.app_role;
  v_existing uuid;
  v_sale public.sales%rowtype;
  v_session uuid;
  v_line record;
  v_prior_refunds numeric(38,2):=0;
  v_line_refunds numeric(38,2):=0;
  v_cancel_refund numeric(14,2);
  v_returned_before numeric(14,3);
  v_refunded_before numeric(14,2);
  v_remaining numeric(14,3);
  v_total_stock_returned numeric(38,3):=0;
  v_cancelled_at timestamptz:=clock_timestamp();
  v_lines jsonb:='[]'::jsonb;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin','seller') then raise exception 'Not authorized'; end if;
  if p_sale_id is null or length(trim(coalesce(p_reason,''))) not between 3 and 240 then
    raise exception 'Cancellation reason is required';
  end if;

  v_existing:=private.claim_idempotency('rpc_cancel_sale',p_idempotency_key,
    jsonb_build_object('sale_id',p_sale_id,'reason',trim(p_reason)));
  if v_existing is not null then return v_existing; end if;

  select * into v_sale from public.sales where id=p_sale_id for update;
  if not found or (v_sale.cashier_id<>v_actor and v_role not in ('owner','admin')) then
    raise exception 'Sale not found or not authorized';
  end if;
  if v_sale.status<>'completed' then raise exception 'Sale is not eligible for cancellation'; end if;

  select coalesce(sum(r.amount),0) into v_prior_refunds
    from public.returns r where r.sale_id=p_sale_id;
  select coalesce(sum(ri.refund_amount),0) into v_line_refunds
    from public.return_items ri join public.returns r on r.id=ri.return_id
   where r.sale_id=p_sale_id;
  if v_prior_refunds<0 or v_prior_refunds>v_sale.total or v_line_refunds is distinct from v_prior_refunds then
    raise exception 'Return history exceeds or does not reconcile to the original sale';
  end if;

  -- The sale row lock serializes returns and cancellation. Validate every line,
  -- refund only the unsatisfied balance, and restore only units not already returned.
  for v_line in
    select i.id,i.product_id,i.quantity,i.unit_cost,i.line_total
      from public.sale_items i where i.sale_id=p_sale_id
     order by i.product_id nulls last,i.id for update
  loop
    select coalesce(sum(ri.quantity),0),coalesce(sum(ri.refund_amount),0)
      into v_returned_before,v_refunded_before
      from public.return_items ri join public.returns r on r.id=ri.return_id
     where ri.sale_item_id=v_line.id and r.sale_id=p_sale_id;
    if v_returned_before<0 or v_returned_before>v_line.quantity
       or v_refunded_before<0 or v_refunded_before>v_line.line_total then
      raise exception 'Return history exceeds the sold line';
    end if;
    v_remaining:=v_line.quantity-v_returned_before;
    if v_line.product_id is not null and v_remaining>0 then
      update public.products
         set stock=stock+v_remaining,updated_at=now()
       where id=v_line.product_id and stock+v_remaining<=99999999999.999;
      if not found then raise exception 'Cancellation would exceed supported stock'; end if;
      insert into public.stock_movements(product_id,kind,quantity,unit_cost,reference_id,created_by,note)
        values(v_line.product_id,'return',v_remaining,v_line.unit_cost,p_sale_id,v_actor,
          'Cancelación: saldo no devuelto de la venta');
      v_total_stock_returned:=v_total_stock_returned+v_remaining;
    end if;
    v_lines:=v_lines||jsonb_build_array(jsonb_build_object(
      'sale_item_id',v_line.id,'sold_quantity',v_line.quantity,
      'previously_returned_quantity',v_returned_before,'restored_quantity',v_remaining,
      'line_total',v_line.line_total,'previously_refunded_amount',v_refunded_before,
      'cancellation_refund_amount',v_line.line_total-v_refunded_before));
  end loop;
  if not exists(select 1 from public.sale_items where sale_id=p_sale_id) then
    raise exception 'Sale has no historical lines to cancel';
  end if;
  v_cancel_refund:=v_sale.total-v_prior_refunds;
  if v_cancel_refund<0 or v_cancel_refund>v_sale.total or v_cancel_refund>999999999999.99 then
    raise exception 'Cancellation refund is outside the original sale balance';
  end if;

  if v_sale.payment_method='cash' and v_cancel_refund>0 then
    select id into v_session from public.cash_sessions where opened_by=v_actor and closed_at is null for update;
    if v_session is null then raise exception 'Open a cash session before issuing a cash refund'; end if;
    if private.cash_available(v_session)<v_cancel_refund then raise exception 'Not enough cash for refund'; end if;
  end if;

  perform set_config('app.rpc_operation','rpc_cancel_sale',true);
  update public.sales set status='cancelled',cancelled_at=v_cancelled_at where id=p_sale_id;
  if v_sale.payment_method='cash' and v_cancel_refund>0 then
    insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
      values(v_session,'refund','outflow','cash',v_cancel_refund,p_sale_id,p_idempotency_key,v_actor);
  end if;
  perform private.finish_idempotency('rpc_cancel_sale',p_idempotency_key,p_sale_id);
  perform private.audit('sale_cancelled','sales',p_sale_id,to_jsonb(v_sale),jsonb_build_object(
    'reason',trim(p_reason),'cancelled_at',v_cancelled_at,'original_total',v_sale.total,
    'previous_refunds',v_prior_refunds,'cancellation_refund',v_cancel_refund,
    'restored_stock_quantity',v_total_stock_returned,'lines',v_lines));
  return p_sale_id;
end;
$$;
revoke all on function public.rpc_cancel_sale(uuid,text,uuid) from public,anon;
grant execute on function public.rpc_cancel_sale(uuid,text,uuid) to authenticated;

-- A cancellation reverses only the balance left after earlier partial refunds.
-- This avoids subtracting an already-refunded amount twice in period reports.
create or replace function public.rpc_financial_summary(p_from date,p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_sales numeric(38,2); v_cancelled numeric(38,2); v_refunds numeric(38,2);
  v_sold_cost numeric(38,2); v_cancelled_goods_cost numeric(38,2); v_returned_goods_cost numeric(38,2);
  v_expenses numeric(38,2); v_other_income numeric(38,2); v_equipment numeric(38,2);
  v_capital numeric(38,2); v_withdrawals numeric(38,2); v_inventory_purchases numeric(38,2);
  v_inventory_cost numeric(38,2); v_inventory_sale_value numeric(38,2);
  v_sale_count bigint; v_return_count bigint; v_unknown_service_cost_lines bigint;
  v_net_sales numeric(38,2); v_cogs numeric(38,2); v_gross_profit numeric(38,2);
  v_net_profit numeric(38,2); v_net_flow numeric(38,2);
  v_today date:=(now() at time zone 'America/Mexico_City')::date;
begin
  if not coalesce(public.is_owner_or_admin(),false) then
    raise exception 'Only an owner or administrator may view financial reports' using errcode='42501';
  end if;
  if p_from is null or p_to is null or p_from>p_to or p_to>v_today or (p_to-p_from)>36524 then
    raise exception 'Invalid reporting period' using errcode='22023';
  end if;
  select coalesce(sum(s.total),0),count(*) into v_sales,v_sale_count from public.sales s
   where (s.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;
  select coalesce(sum(greatest(s.total-coalesce(r.amount,0),0)),0) into v_cancelled
    from public.sales s
    left join lateral (select sum(x.amount) amount from public.returns x
      where x.sale_id=s.id and x.created_at<=s.cancelled_at) r on true
   where s.status='cancelled' and s.cancelled_at is not null
     and (s.cancelled_at at time zone 'America/Mexico_City')::date between p_from and p_to;
  select coalesce(sum(r.amount),0),count(*) into v_refunds,v_return_count from public.returns r
   where (r.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;
  select coalesce(sum(i.quantity*i.unit_cost),0) into v_sold_cost from public.sale_items i join public.sales s on s.id=i.sale_id
   where (s.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;
  select coalesce(sum(greatest(i.quantity-coalesce(rr.quantity,0),0)*i.unit_cost),0) into v_cancelled_goods_cost
    from public.sale_items i join public.sales s on s.id=i.sale_id
    left join lateral (select sum(ri.quantity) quantity from public.return_items ri
      join public.returns r on r.id=ri.return_id where ri.sale_item_id=i.id and r.created_at<=s.cancelled_at) rr on true
   where i.product_id is not null and s.status='cancelled' and s.cancelled_at is not null
     and (s.cancelled_at at time zone 'America/Mexico_City')::date between p_from and p_to;
  select coalesce(sum(ri.quantity*i.unit_cost),0) into v_returned_goods_cost
    from public.return_items ri join public.returns r on r.id=ri.return_id join public.sale_items i on i.id=ri.sale_item_id
   where i.product_id is not null and (r.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;
  select coalesce(sum(e.amount) filter(where e.kind='operating_expense'),0),
         coalesce(sum(e.amount) filter(where e.kind='other_income'),0),
         coalesce(sum(e.amount) filter(where e.kind='equipment_investment'),0),
         coalesce(sum(e.amount) filter(where e.kind='capital_contribution'),0),
         coalesce(sum(e.amount) filter(where e.kind='owner_withdrawal'),0)
    into v_expenses,v_other_income,v_equipment,v_capital,v_withdrawals
    from public.financial_entries_effective e where e.occurred_on between p_from and p_to;
  select coalesce(sum(p.subtotal),0) into v_inventory_purchases from public.purchase_orders p
   where p.status='received' and (p.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;
  select coalesce(round(sum(p.stock*c.average_cost),2),0),coalesce(round(sum(p.stock*p.sale_price),2),0)
    into v_inventory_cost,v_inventory_sale_value from public.products p join public.product_costs c on c.product_id=p.id where p.stock>0;
  select count(*) into v_unknown_service_cost_lines from public.sale_items i join public.sales s on s.id=i.sale_id
   where i.product_id is null and not i.service_cost_known and (s.created_at at time zone 'America/Mexico_City')::date between p_from and p_to;
  v_net_sales:=round(v_sales-v_cancelled-v_refunds,2);
  v_cogs:=round(v_sold_cost-v_cancelled_goods_cost-v_returned_goods_cost,2);
  v_gross_profit:=round(v_net_sales-v_cogs,2);
  v_net_profit:=round(v_gross_profit-v_expenses+v_other_income,2);
  v_net_flow:=round(v_net_sales+v_other_income+v_capital-v_expenses-v_inventory_purchases-v_equipment-v_withdrawals,2);
  return jsonb_build_object(
    'from_date',p_from,'to_date',p_to,'gross_sales',round(v_sales,2),'cancellations',round(v_cancelled,2),
    'refunds',round(v_refunds,2),'net_sales',v_net_sales,'transactions',v_sale_count,'returns',v_return_count,
    'average_ticket',case when v_sale_count=0 then 0 else round(v_net_sales/v_sale_count,2) end,
    'cost_of_goods_sold',case when v_unknown_service_cost_lines>0 then null else v_cogs end,
    'gross_profit',case when v_unknown_service_cost_lines>0 then null else v_gross_profit end,
    'gross_margin_percent',case when v_unknown_service_cost_lines>0 then null when v_net_sales=0 then 0 else round(v_gross_profit/v_net_sales*100,2) end,
    'operating_expenses',round(v_expenses,2),'other_income',round(v_other_income,2),
    'net_administrative_profit',case when v_unknown_service_cost_lines>0 then null else v_net_profit end,
    'net_margin_percent',case when v_unknown_service_cost_lines>0 then null when v_net_sales=0 then 0 else round(v_net_profit/v_net_sales*100,2) end,
    'inventory_purchases',round(v_inventory_purchases,2),'equipment_investment',round(v_equipment,2),
    'capital_contributions',round(v_capital,2),'owner_withdrawals',round(v_withdrawals,2),'net_cash_flow',v_net_flow,
    'inventory_cost_current',v_inventory_cost,'inventory_sale_value_current',v_inventory_sale_value,
    'inventory_potential_profit_current',round(v_inventory_sale_value-v_inventory_cost,2),
    'unknown_service_cost_lines',v_unknown_service_cost_lines,'timezone','America/Mexico_City');
end;
$$;
revoke all on function public.rpc_financial_summary(date,date) from public,anon;
grant execute on function public.rpc_financial_summary(date,date) to authenticated;

-- Financial income event aggregation. Product category was not snapshotted on
-- legacy sale lines, so merchandise/services are the guaranteed historical buckets.
create or replace function public.rpc_income_breakdown(p_from date,p_to date)
returns table(income_type text,category text,gross_amount numeric,cancellation_amount numeric,refund_amount numeric,net_amount numeric)
language plpgsql stable security definer set search_path=public,private,pg_temp as $$
begin
  if not coalesce(public.is_owner_or_admin(),false) then raise exception 'Only an owner or administrator may view income reports' using errcode='42501'; end if;
  if p_from is null or p_to is null or p_from>p_to or p_to>(now() at time zone 'America/Mexico_City')::date or (p_to-p_from)>36524 then
    raise exception 'Invalid reporting period' using errcode='22023';
  end if;
  return query
  with events as (
    select case when i.product_id is null then 'service' else 'merchandise' end income_type,
      case when i.product_id is null then 'Servicios' else 'Mercancía' end category,
      sum(i.line_total)::numeric(38,2) gross_amount,0::numeric(38,2) cancellation_amount,0::numeric(38,2) refund_amount
    from public.sale_items i join public.sales s on s.id=i.sale_id
    where (s.created_at at time zone 'America/Mexico_City')::date between p_from and p_to
    group by 1,2
    union all
    select case when i.product_id is null then 'service' else 'merchandise' end,
      case when i.product_id is null then 'Servicios' else 'Mercancía' end,
      0::numeric(38,2),sum(greatest(i.line_total-coalesce(prior.refunded,0),0))::numeric(38,2),0::numeric(38,2)
    from public.sale_items i join public.sales s on s.id=i.sale_id
    left join lateral (select sum(ri.refund_amount) refunded from public.return_items ri join public.returns r on r.id=ri.return_id
      where ri.sale_item_id=i.id and r.created_at<=s.cancelled_at) prior on true
    where s.status='cancelled' and s.cancelled_at is not null
      and (s.cancelled_at at time zone 'America/Mexico_City')::date between p_from and p_to
    group by 1,2
    union all
    select case when i.product_id is null then 'service' else 'merchandise' end,
      case when i.product_id is null then 'Servicios' else 'Mercancía' end,
      0::numeric(38,2),0::numeric(38,2),sum(ri.refund_amount)::numeric(38,2)
    from public.return_items ri join public.returns r on r.id=ri.return_id join public.sale_items i on i.id=ri.sale_item_id
    where (r.created_at at time zone 'America/Mexico_City')::date between p_from and p_to
    group by 1,2
    union all
    select 'other_income','Otros ingresos · '||e.category,sum(e.amount)::numeric(38,2),0::numeric(38,2),0::numeric(38,2)
    from public.financial_entries_effective e
    where e.kind='other_income' and e.occurred_on between p_from and p_to group by e.category
  )
  select ev.income_type,ev.category,sum(ev.gross_amount)::numeric(38,2),sum(ev.cancellation_amount)::numeric(38,2),
    sum(ev.refund_amount)::numeric(38,2),(sum(ev.gross_amount)-sum(ev.cancellation_amount)-sum(ev.refund_amount))::numeric(38,2)
  from events ev group by ev.income_type,ev.category order by ev.income_type,ev.category;
end;
$$;
revoke all on function public.rpc_income_breakdown(date,date) from public,anon;
grant execute on function public.rpc_income_breakdown(date,date) to authenticated;

-- Read-only history projection retains source values and approved corrections.
create or replace view public.financial_entry_history with (security_invoker=true) as
select e.id,e.kind,
  e.category original_category,coalesce(c.corrected_category,e.category) category,
  e.description original_description,coalesce(c.corrected_description,e.description) description,
  e.amount original_amount,coalesce(c.corrected_amount,e.amount) amount,
  e.occurred_on original_occurred_on,coalesce(c.corrected_on,e.occurred_on) occurred_on,
  e.payment_method,e.reference,e.receipt_url,e.created_by,e.created_at,
  creator.display_name created_by_name,
  c.corrected_amount,c.corrected_category,c.corrected_description,c.corrected_on,
  c.reason correction_reason,c.corrected_by,c.created_at correction_created_at,
  corrector.display_name corrected_by_name
from public.financial_entries e
left join public.financial_entry_corrections c on c.original_entry_id=e.id
left join public.profiles creator on creator.id=e.created_by
left join public.profiles corrector on corrector.id=c.corrected_by;
grant select on public.financial_entry_history to authenticated;

commit;
