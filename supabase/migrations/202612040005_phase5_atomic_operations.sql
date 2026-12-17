-- Atomic sale, purchase and cash-session procedures.
begin;

alter table public.purchase_orders add column if not exists cash_session_id uuid references public.cash_sessions(id);
create index if not exists purchase_orders_cash_session_idx on public.purchase_orders(cash_session_id);

create or replace function private.claim_idempotency(p_operation text,p_key uuid,p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_result uuid;
  v_payload jsonb;
  v_actor uuid := auth.uid();
begin
  if v_actor is null or p_key is null then raise exception 'Authenticated actor and idempotency key are required'; end if;
  insert into private.idempotency_requests(actor_id,operation,idempotency_key,payload)
  values(v_actor,p_operation,p_key,p_payload)
  on conflict(actor_id,operation,idempotency_key) do nothing
  returning result_id into v_result;
  if found then return null; end if;
  select payload,result_id into v_payload,v_result from private.idempotency_requests
    where actor_id=v_actor and operation=p_operation and idempotency_key=p_key;
  if v_payload is distinct from p_payload then raise exception 'Idempotency key was reused with a different request'; end if;
  if v_result is null then raise exception 'Matching operation is still in progress'; end if;
  return v_result;
end;
$$;
revoke all on function private.claim_idempotency(text,uuid,jsonb) from public, anon, authenticated;

create or replace function private.finish_idempotency(p_operation text,p_key uuid,p_result uuid)
returns void
language sql
security definer
set search_path = public, private, pg_temp
as $$
  update private.idempotency_requests
  set result_id=p_result
  where actor_id=auth.uid() and operation=p_operation and idempotency_key=p_key and result_id is null
$$;
revoke all on function private.finish_idempotency(text,uuid,uuid) from public, anon, authenticated;

create or replace function private.audit(p_action text,p_table text,p_row uuid,p_before jsonb,p_after jsonb)
returns void
language sql
security definer
set search_path = public, private, pg_temp
as $$
  insert into public.audit_log(actor_id,action,table_name,row_id,before_data,after_data)
  values(auth.uid(),p_action,p_table,p_row,p_before,p_after)
$$;
revoke all on function private.audit(text,text,uuid,jsonb,jsonb) from public, anon, authenticated;

create or replace function private.cash_available(p_session uuid)
returns numeric
language sql
stable
security definer
set search_path = public, private, pg_temp
as $$
  select c.opening_amount + coalesce(sum(case when m.flow='inflow' then m.amount else -m.amount end),0)
  from public.cash_sessions c
  left join public.cash_movements m on m.session_id=c.id and m.payment_method='cash'
  where c.id=p_session
  group by c.id,c.opening_amount
$$;
revoke all on function private.cash_available(uuid) from public, anon, authenticated;

create or replace function public.rpc_open_cash(p_opening_amount numeric,p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
  v_existing uuid;
  v_id uuid;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin','seller') then raise exception 'Not authorized'; end if;
  if p_opening_amount is null or p_opening_amount<0 or p_opening_amount>999999999999.99 then raise exception 'Opening cash outside supported range'; end if;
  v_existing:=private.claim_idempotency('rpc_open_cash',p_idempotency_key,jsonb_build_object('opening_amount',p_opening_amount));
  if v_existing is not null then return v_existing; end if;
  if exists(select 1 from public.cash_sessions where opened_by=v_actor and closed_at is null) then raise exception 'A cash session is already open for this user'; end if;
  insert into public.cash_sessions(opened_by,opening_amount) values(v_actor,p_opening_amount) returning id into v_id;
  perform private.finish_idempotency('rpc_open_cash',p_idempotency_key,v_id);
  perform private.audit('cash_opened','cash_sessions',v_id,null,jsonb_build_object('opening_amount',p_opening_amount));
  return v_id;
end;
$$;

create or replace function public.rpc_close_cash(p_session_id uuid,p_counted_amount numeric,p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
  v_existing uuid;
  v_session public.cash_sessions%rowtype;
  v_inflows numeric(14,2);
  v_outflows numeric(14,2);
  v_expected numeric(14,2);
  v_difference numeric(14,2);
  v_closed_at timestamptz := clock_timestamp();
  v_snapshot jsonb;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin','seller') then raise exception 'Not authorized'; end if;
  if p_counted_amount is null or p_counted_amount<0 or p_counted_amount>999999999999.99 then raise exception 'Counted cash outside supported range'; end if;
  v_existing:=private.claim_idempotency('rpc_close_cash',p_idempotency_key,jsonb_build_object('session_id',p_session_id,'counted_amount',p_counted_amount));
  if v_existing is not null then return v_existing; end if;
  select * into v_session from public.cash_sessions where id=p_session_id for update;
  if not found or (v_session.opened_by<>v_actor and v_role not in ('owner','admin')) then raise exception 'Cash session not found or not authorized'; end if;
  if v_session.closed_at is not null then raise exception 'Cash session is already closed'; end if;
  select coalesce(sum(amount) filter(where flow='inflow'),0),coalesce(sum(amount) filter(where flow='outflow'),0)
    into v_inflows,v_outflows
    from public.cash_movements where session_id=p_session_id and payment_method='cash';
  v_expected:=v_session.opening_amount+v_inflows-v_outflows;
  if v_expected<0 or v_expected>999999999999.99 then raise exception 'Expected cash outside supported range'; end if;
  v_difference:=p_counted_amount-v_expected;
  if abs(v_difference)>999999999999.99 then raise exception 'Cash difference outside supported range'; end if;
  v_snapshot:=jsonb_build_object('opening_amount',v_session.opening_amount,'cash_inflows',v_inflows,'cash_outflows',v_outflows,'expected_amount',v_expected,'counted_amount',p_counted_amount,'difference',v_difference,'closed_at',v_closed_at,'closed_by',v_actor);
  perform set_config('app.rpc_operation','rpc_close_cash',true);
  update public.cash_sessions set closed_by=v_actor,expected_amount=v_expected,counted_amount=p_counted_amount,closed_at=v_closed_at,close_snapshot=v_snapshot
  where id=p_session_id;
  perform private.finish_idempotency('rpc_close_cash',p_idempotency_key,p_session_id);
  perform private.audit('cash_closed','cash_sessions',p_session_id,null,v_snapshot);
  return p_session_id;
end;
$$;

create or replace function public.rpc_create_sale(p_items jsonb,p_payment_method text,p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
  v_existing uuid;
  v_session uuid;
  v_sale uuid;
  v_line record;
  v_stock numeric(14,3);
  v_price numeric(14,4);
  v_cost numeric(14,4);
  v_name text;
  v_line_total numeric(14,2);
  v_total numeric(14,2):=0;
  v_after numeric(14,3);
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin','seller') then raise exception 'Not authorized'; end if;
  if p_payment_method is null or p_payment_method not in ('cash','card','transfer') then raise exception 'Unsupported payment method'; end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>100 then raise exception 'Sale must contain 1 to 100 lines'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e(value) where jsonb_typeof(value)<>'object' or not (value ? 'product_id') or not (value ? 'quantity')) then raise exception 'Invalid sale line'; end if;
  v_existing:=private.claim_idempotency('rpc_create_sale',p_idempotency_key,jsonb_build_object('items',p_items,'payment_method',p_payment_method));
  if v_existing is not null then return v_existing; end if;
  select id into v_session from public.cash_sessions where opened_by=v_actor and closed_at is null for update;
  if v_session is null then raise exception 'Open a cash session before selling'; end if;
  -- Lock inventory in stable product-id order, validate quantities and compute line-rounded totals.
  for v_line in
    select (value->>'product_id')::uuid as product_id,sum((value->>'quantity')::numeric) as quantity
    from jsonb_array_elements(p_items) e(value) group by 1 order by 1
  loop
    if v_line.quantity<=0 or v_line.quantity>99999999999.999 or scale(v_line.quantity)>3 then raise exception 'Invalid sale quantity'; end if;
    select p.stock,p.sale_price,p.name,coalesce(c.average_cost,0)
      into v_stock,v_price,v_name,v_cost
      from public.products p left join public.product_costs c on c.product_id=p.id
      where p.id=v_line.product_id and p.is_active for update of p;
    if not found then raise exception 'Product is missing or inactive'; end if;
    if v_stock<v_line.quantity then raise exception 'Insufficient stock for %',v_name; end if;
    v_line_total:=round(v_price*v_line.quantity,2);
    if v_line_total>999999999999.99 then raise exception 'Sale line exceeds monetary limit'; end if;
    v_total:=v_total+v_line_total;
    if v_total>999999999999.99 then raise exception 'Sale total exceeds monetary limit'; end if;
  end loop;
  insert into public.sales(cashier_id,status,subtotal,discount,total,payment_method)
    values(v_actor,'completed',v_total,0,v_total,p_payment_method) returning id into v_sale;
  for v_line in
    select (value->>'product_id')::uuid as product_id,sum((value->>'quantity')::numeric) as quantity
    from jsonb_array_elements(p_items) e(value) group by 1 order by 1
  loop
    select p.stock,p.sale_price,p.name,coalesce(c.average_cost,0)
      into v_stock,v_price,v_name,v_cost
      from public.products p left join public.product_costs c on c.product_id=p.id
      where p.id=v_line.product_id for update of p;
    v_line_total:=round(v_price*v_line.quantity,2);
    update public.products set stock=stock-v_line.quantity,updated_at=now()
      where id=v_line.product_id and stock>=v_line.quantity returning stock into v_after;
    if not found then raise exception 'Stock changed during sale'; end if;
    insert into public.sale_items(sale_id,product_id,description,quantity,unit_price,unit_cost,discount,line_total)
      values(v_sale,v_line.product_id,v_name,v_line.quantity,v_price,v_cost,0,v_line_total);
    insert into public.stock_movements(product_id,kind,quantity,unit_cost,reference_id,created_by)
      values(v_line.product_id,'sale',-v_line.quantity,v_cost,v_sale,v_actor);
  end loop;
  if p_payment_method='cash' then
    insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
      values(v_session,'sale','inflow','cash',v_total,v_sale,p_idempotency_key,v_actor);
  end if;
  perform private.finish_idempotency('rpc_create_sale',p_idempotency_key,v_sale);
  perform private.audit('sale_created','sales',v_sale,null,jsonb_build_object('total',v_total,'payment_method',p_payment_method,'cash_session_id',v_session));
  return v_sale;
end;
$$;

create or replace function public.rpc_cancel_sale(p_sale_id uuid,p_reason text,p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
  v_existing uuid;
  v_sale public.sales%rowtype;
  v_session uuid;
  v_line record;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin','seller') then raise exception 'Not authorized'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Cancellation reason is required'; end if;
  v_existing:=private.claim_idempotency('rpc_cancel_sale',p_idempotency_key,jsonb_build_object('sale_id',p_sale_id,'reason',trim(p_reason)));
  if v_existing is not null then return v_existing; end if;
  select * into v_sale from public.sales where id=p_sale_id for update;
  if not found or (v_sale.cashier_id<>v_actor and v_role not in ('owner','admin')) then raise exception 'Sale not found or not authorized'; end if;
  if v_sale.status<>'completed' then raise exception 'Sale is not eligible for cancellation'; end if;
  if v_sale.payment_method='cash' then
    select id into v_session from public.cash_sessions where opened_by=v_actor and closed_at is null for update;
    if v_session is null then raise exception 'Open a cash session before issuing a cash refund'; end if;
    if private.cash_available(v_session)<v_sale.total then raise exception 'Not enough cash for refund'; end if;
  end if;
  for v_line in select product_id,quantity,unit_cost from public.sale_items where sale_id=p_sale_id and product_id is not null order by product_id
  loop
    update public.products set stock=stock+v_line.quantity,updated_at=now() where id=v_line.product_id;
    insert into public.stock_movements(product_id,kind,quantity,unit_cost,reference_id,created_by)
      values(v_line.product_id,'return',v_line.quantity,v_line.unit_cost,p_sale_id,v_actor);
  end loop;
  perform set_config('app.rpc_operation','rpc_cancel_sale',true);
  update public.sales set status='cancelled',cancelled_at=clock_timestamp() where id=p_sale_id;
  if v_sale.payment_method='cash' then
    insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
      values(v_session,'refund','outflow','cash',v_sale.total,p_sale_id,p_idempotency_key,v_actor);
  end if;
  perform private.finish_idempotency('rpc_cancel_sale',p_idempotency_key,p_sale_id);
  perform private.audit('sale_cancelled','sales',p_sale_id,to_jsonb(v_sale),jsonb_build_object('reason',trim(p_reason),'cancelled_at',clock_timestamp()));
  return p_sale_id;
end;
$$;

create or replace function public.rpc_receive_purchase(p_supplier_id uuid,p_items jsonb,p_payment_method text,p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
  v_existing uuid;
  v_session uuid;
  v_purchase uuid;
  v_line record;
  v_stock numeric(14,3);
  v_cost numeric(14,4);
  v_next_cost numeric(14,4);
  v_qty numeric(14,3);
  v_unit_cost numeric(14,4);
  v_line_total numeric(14,2);
  v_total numeric(14,2):=0;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only an owner or administrator may receive purchases'; end if;
  if not exists(select 1 from public.suppliers where id=p_supplier_id) then raise exception 'Supplier not found'; end if;
  if p_payment_method not in ('cash','card','transfer') then raise exception 'Unsupported payment method'; end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>500 then raise exception 'Purchase must contain 1 to 500 lines'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e(value) where jsonb_typeof(value)<>'object' or not (value ? 'product_id') or not (value ? 'quantity') or not (value ? 'unit_cost')) then raise exception 'Invalid purchase line'; end if;
  v_existing:=private.claim_idempotency('rpc_receive_purchase',p_idempotency_key,jsonb_build_object('supplier_id',p_supplier_id,'items',p_items,'payment_method',p_payment_method));
  if v_existing is not null then return v_existing; end if;
  if p_payment_method='cash' then
    select id into v_session from public.cash_sessions where opened_by=v_actor and closed_at is null for update;
    if v_session is null then raise exception 'Open a cash session before a cash purchase'; end if;
  end if;
  for v_line in
    select (value->>'product_id')::uuid product_id,sum((value->>'quantity')::numeric) quantity,min((value->>'unit_cost')::numeric) unit_cost
    from jsonb_array_elements(p_items) e(value) group by 1 order by 1
  loop
    if v_line.quantity<=0 or v_line.quantity>99999999999.999 or scale(v_line.quantity)>3
       or v_line.unit_cost<0 or v_line.unit_cost>9999999999.9999 or scale(v_line.unit_cost)>4 then raise exception 'Invalid purchase quantity or unit cost'; end if;
    if exists(select 1 from jsonb_array_elements(p_items) e(value) where (value->>'product_id')::uuid=v_line.product_id and (value->>'unit_cost')::numeric<>v_line.unit_cost) then raise exception 'Group repeated product quantities only when unit costs match'; end if;
    select stock into v_stock from public.products where id=v_line.product_id and is_active for update;
    if not found then raise exception 'Product is missing or inactive'; end if;
    if v_stock+v_line.quantity>99999999999.999 then raise exception 'Inventory quantity exceeds supported range'; end if;
    v_line_total:=round(v_line.unit_cost*v_line.quantity,2);
    if v_line_total>999999999999.99 then raise exception 'Purchase line exceeds monetary limit'; end if;
    v_total:=v_total+v_line_total;
    if v_total>999999999999.99 then raise exception 'Purchase total exceeds monetary limit'; end if;
  end loop;
  if p_payment_method='cash' and private.cash_available(v_session)<v_total then raise exception 'Not enough cash for purchase'; end if;
  insert into public.purchase_orders(supplier_id,status,subtotal,created_by,idempotency_key,payment_method,cash_session_id)
    values(p_supplier_id,'received',v_total,v_actor,p_idempotency_key,p_payment_method,v_session) returning id into v_purchase;
  for v_line in
    select (value->>'product_id')::uuid product_id,sum((value->>'quantity')::numeric) quantity,min((value->>'unit_cost')::numeric) unit_cost
    from jsonb_array_elements(p_items) e(value) group by 1 order by 1
  loop
    v_qty:=v_line.quantity;v_unit_cost:=v_line.unit_cost;
    select stock into v_stock from public.products where id=v_line.product_id for update;
    select coalesce(average_cost,0) into v_cost from public.product_costs where product_id=v_line.product_id for update;
    v_next_cost:=case when v_stock=0 then v_unit_cost else round(((v_cost*v_stock)+(v_unit_cost*v_qty))/(v_stock+v_qty),4) end;
    v_line_total:=round(v_unit_cost*v_qty,2);
    insert into public.purchase_items(purchase_id,product_id,quantity,unit_cost,line_total)
      values(v_purchase,v_line.product_id,v_qty,v_unit_cost,v_line_total);
    update public.products set stock=stock+v_qty,updated_at=now() where id=v_line.product_id;
    update public.product_costs set average_cost=v_next_cost,updated_at=now() where product_id=v_line.product_id;
    insert into public.stock_movements(product_id,kind,quantity,unit_cost,reference_id,created_by)
      values(v_line.product_id,'purchase',v_qty,v_unit_cost,v_purchase,v_actor);
  end loop;
  if p_payment_method='cash' then
    insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
      values(v_session,'purchase','outflow','cash',v_total,v_purchase,p_idempotency_key,v_actor);
  end if;
  perform private.finish_idempotency('rpc_receive_purchase',p_idempotency_key,v_purchase);
  perform private.audit('purchase_received','purchase_orders',v_purchase,null,jsonb_build_object('total',v_total,'payment_method',p_payment_method,'items',p_items));
  return v_purchase;
end;
$$;

revoke all on function public.rpc_open_cash(numeric,uuid) from public, anon;
revoke all on function public.rpc_close_cash(uuid,numeric,uuid) from public, anon;
revoke all on function public.rpc_create_sale(jsonb,text,uuid) from public, anon;
revoke all on function public.rpc_cancel_sale(uuid,text,uuid) from public, anon;
revoke all on function public.rpc_receive_purchase(uuid,jsonb,text,uuid) from public, anon;
grant execute on function public.rpc_open_cash(numeric,uuid) to authenticated;
grant execute on function public.rpc_close_cash(uuid,numeric,uuid) to authenticated;
grant execute on function public.rpc_create_sale(jsonb,text,uuid) to authenticated;
grant execute on function public.rpc_cancel_sale(uuid,text,uuid) to authenticated;
grant execute on function public.rpc_receive_purchase(uuid,jsonb,text,uuid) to authenticated;

commit;
