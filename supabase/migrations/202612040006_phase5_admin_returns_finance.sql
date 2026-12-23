-- Controlled product, finance, inventory and partial-return operations.
begin;

create or replace function public.rpc_create_product(
  p_sku text,p_name text,p_category_id uuid,p_supplier_id uuid,p_unit text,
  p_unit_cost numeric,p_sale_price numeric,p_min_stock numeric,p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid:=auth.uid();
  v_role public.app_role;
  v_existing uuid;
  v_product uuid;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only an owner or administrator may create products'; end if;
  if length(trim(coalesce(p_sku,'')))=0 or length(trim(coalesce(p_name,'')))=0 or length(trim(coalesce(p_unit,'')))=0 then raise exception 'SKU, name and unit are required'; end if;
  if p_unit_cost is null or p_unit_cost<0 or p_unit_cost>9999999999.9999 or scale(p_unit_cost)>4 then raise exception 'Unit cost outside numeric(14,4)'; end if;
  if p_sale_price is null or p_sale_price<0 or p_sale_price>9999999999.9999 or scale(p_sale_price)>4 then raise exception 'Sale price outside numeric(14,4)'; end if;
  if p_min_stock is null or p_min_stock<0 or p_min_stock>99999999999.999 or scale(p_min_stock)>3 then raise exception 'Minimum stock outside numeric(14,3)'; end if;
  v_existing:=private.claim_idempotency('rpc_create_product',p_idempotency_key,jsonb_build_object('sku',p_sku,'name',p_name,'category_id',p_category_id,'supplier_id',p_supplier_id,'unit',p_unit,'unit_cost',p_unit_cost,'sale_price',p_sale_price,'min_stock',p_min_stock));
  if v_existing is not null then return v_existing; end if;
  insert into public.products(sku,name,category_id,supplier_id,unit,sale_price,min_stock)
  values(trim(p_sku),trim(p_name),p_category_id,p_supplier_id,trim(p_unit),p_sale_price,p_min_stock)
  returning id into v_product;
  insert into public.product_costs(product_id,average_cost) values(v_product,p_unit_cost);
  insert into public.price_history(product_id,old_price,new_price,changed_by) values(v_product,0,p_sale_price,v_actor);
  perform private.finish_idempotency('rpc_create_product',p_idempotency_key,v_product);
  perform private.audit('product_created','products',v_product,null,jsonb_build_object('sku',p_sku,'name',p_name,'sale_price',p_sale_price));
  return v_product;
end;
$$;

create or replace function public.rpc_update_product(
  p_product_id uuid,p_name text,p_category_id uuid,p_supplier_id uuid,p_unit text,p_min_stock numeric,p_is_active boolean,p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_before jsonb;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only an owner or administrator may edit products'; end if;
  if length(trim(coalesce(p_name,'')))=0 or length(trim(coalesce(p_unit,'')))=0 or p_min_stock is null or p_min_stock<0 or p_min_stock>99999999999.999 or scale(p_min_stock)>3 then raise exception 'Invalid product fields'; end if;
  v_existing:=private.claim_idempotency('rpc_update_product',p_idempotency_key,jsonb_build_object('product_id',p_product_id,'name',p_name,'category_id',p_category_id,'supplier_id',p_supplier_id,'unit',p_unit,'min_stock',p_min_stock,'is_active',p_is_active));
  if v_existing is not null then return v_existing; end if;
  select to_jsonb(p) into v_before from public.products p where p.id=p_product_id for update;
  if v_before is null then raise exception 'Product not found'; end if;
  update public.products set name=trim(p_name),category_id=p_category_id,supplier_id=p_supplier_id,unit=trim(p_unit),min_stock=p_min_stock,is_active=p_is_active,updated_at=now() where id=p_product_id;
  perform private.finish_idempotency('rpc_update_product',p_idempotency_key,p_product_id);
  perform private.audit('product_updated','products',p_product_id,v_before,jsonb_build_object('name',p_name,'category_id',p_category_id,'supplier_id',p_supplier_id,'unit',p_unit,'min_stock',p_min_stock,'is_active',p_is_active));
  return p_product_id;
end;
$$;

create or replace function public.rpc_set_product_price(p_product_id uuid,p_sale_price numeric,p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_old numeric(14,4);
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only an owner or administrator may change prices'; end if;
  if p_sale_price is null or p_sale_price<0 or p_sale_price>9999999999.9999 or scale(p_sale_price)>4 then raise exception 'Sale price outside numeric(14,4)'; end if;
  v_existing:=private.claim_idempotency('rpc_set_product_price',p_idempotency_key,jsonb_build_object('product_id',p_product_id,'sale_price',p_sale_price));
  if v_existing is not null then return v_existing; end if;
  select sale_price into v_old from public.products where id=p_product_id for update;
  if not found then raise exception 'Product not found'; end if;
  update public.products set sale_price=p_sale_price,updated_at=now() where id=p_product_id;
  insert into public.price_history(product_id,old_price,new_price,changed_by) values(p_product_id,v_old,p_sale_price,v_actor);
  perform private.finish_idempotency('rpc_set_product_price',p_idempotency_key,p_product_id);
  perform private.audit('product_price_changed','products',p_product_id,jsonb_build_object('sale_price',v_old),jsonb_build_object('sale_price',p_sale_price));
  return p_product_id;
end;
$$;

create or replace function public.rpc_adjust_stock(p_product_id uuid,p_quantity numeric,p_kind public.stock_movement_kind,p_reason text,p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_product public.products%rowtype;v_cost numeric(14,4);
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only an owner or administrator may adjust stock'; end if;
  if p_kind not in ('adjustment','waste','damage') or p_quantity is null or p_quantity=0 or abs(p_quantity)>99999999999.999 or scale(p_quantity)>3 or length(trim(coalesce(p_reason,'')))<3 then raise exception 'Invalid stock adjustment'; end if;
  v_existing:=private.claim_idempotency('rpc_adjust_stock',p_idempotency_key,jsonb_build_object('product_id',p_product_id,'quantity',p_quantity,'kind',p_kind,'reason',trim(p_reason)));
  if v_existing is not null then return v_existing; end if;
  select * into v_product from public.products where id=p_product_id and is_active for update;
  if not found then raise exception 'Product not found or inactive'; end if;
  if v_product.stock+p_quantity<0 or v_product.stock+p_quantity>99999999999.999 then raise exception 'Adjustment would exceed supported stock'; end if;
  select average_cost into v_cost from public.product_costs where product_id=p_product_id;
  update public.products set stock=stock+p_quantity,updated_at=now() where id=p_product_id;
  insert into public.stock_movements(product_id,kind,quantity,unit_cost,reference_id,note,created_by)
    values(p_product_id,p_kind,p_quantity,v_cost,p_idempotency_key,trim(p_reason),v_actor);
  perform private.finish_idempotency('rpc_adjust_stock',p_idempotency_key,p_product_id);
  perform private.audit('stock_adjusted','products',p_product_id,to_jsonb(v_product),jsonb_build_object('quantity_delta',p_quantity,'kind',p_kind,'reason',trim(p_reason)));
  return p_product_id;
end;
$$;

create or replace function public.rpc_record_financial_entry(
  p_kind public.financial_entry_kind,p_category text,p_description text,p_amount numeric,p_payment_method text,p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_entry uuid;v_session uuid;v_flow text;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin') then raise exception 'Only an owner or administrator may record financial entries'; end if;
  if length(trim(coalesce(p_category,'')))=0 or length(trim(coalesce(p_description,'')))=0 or p_amount is null or p_amount<=0 or p_amount>999999999999.99 or scale(p_amount)>2 then raise exception 'Invalid financial entry'; end if;
  if p_payment_method not in ('cash','card','transfer') then raise exception 'Unsupported payment method'; end if;
  v_existing:=private.claim_idempotency('rpc_record_financial_entry',p_idempotency_key,jsonb_build_object('kind',p_kind,'category',p_category,'description',p_description,'amount',p_amount,'payment_method',p_payment_method));
  if v_existing is not null then return v_existing; end if;
  if p_payment_method='cash' then
    select id into v_session from public.cash_sessions where opened_by=v_actor and closed_at is null for update;
    if v_session is null then raise exception 'Open a cash session before recording a cash movement'; end if;
    if p_kind in ('operating_expense','equipment_investment','owner_withdrawal') and private.cash_available(v_session)<p_amount then raise exception 'Not enough cash for this movement'; end if;
  end if;
  insert into public.financial_entries(kind,category,description,amount,payment_method,created_by,idempotency_key)
    values(p_kind,trim(p_category),trim(p_description),p_amount,p_payment_method,v_actor,p_idempotency_key) returning id into v_entry;
  if p_payment_method='cash' then
    v_flow:=case when p_kind in ('other_income','capital_contribution') then 'inflow' else 'outflow' end;
    insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
      values(v_session,case p_kind when 'operating_expense' then 'expense' when 'other_income' then 'income' when 'capital_contribution' then 'capital' when 'owner_withdrawal' then 'withdrawal' else 'purchase' end,v_flow,'cash',p_amount,v_entry,p_idempotency_key,v_actor);
  end if;
  perform private.finish_idempotency('rpc_record_financial_entry',p_idempotency_key,v_entry);
  perform private.audit('financial_entry_created','financial_entries',v_entry,null,jsonb_build_object('kind',p_kind,'category',p_category,'amount',p_amount,'payment_method',p_payment_method));
  return v_entry;
end;
$$;

create or replace function public.rpc_process_return(p_sale_id uuid,p_items jsonb,p_reason text,p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_sale public.sales%rowtype;v_session uuid;v_return uuid;
  v_line record;v_product_id uuid;v_sold numeric(14,3);v_previously_returned numeric(14,3);v_requested numeric(14,3);
  v_line_total numeric(14,2);v_prior_refund numeric(14,2);v_refund numeric(14,2);v_total numeric(14,2):=0;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role not in ('owner','admin','seller') then raise exception 'Not authorized'; end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>100 then raise exception 'Return must contain 1 to 100 lines'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Return reason is required'; end if;
  v_existing:=private.claim_idempotency('rpc_process_return',p_idempotency_key,jsonb_build_object('sale_id',p_sale_id,'items',p_items,'reason',trim(p_reason)));
  if v_existing is not null then return v_existing; end if;
  select * into v_sale from public.sales where id=p_sale_id for update;
  if not found or (v_sale.cashier_id<>v_actor and v_role not in ('owner','admin')) then raise exception 'Sale not found or not authorized'; end if;
  if v_sale.status<>'completed' then raise exception 'Sale is not eligible for return'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e(value) where jsonb_typeof(value)<>'object' or not (value ? 'sale_item_id') or not (value ? 'quantity')) then raise exception 'Invalid return line'; end if;
  for v_line in
    select (value->>'sale_item_id')::uuid sale_item_id,sum((value->>'quantity')::numeric) quantity
    from jsonb_array_elements(p_items) e(value) group by 1 order by 1
  loop
    if v_line.quantity<=0 or v_line.quantity>99999999999.999 or scale(v_line.quantity)>3 then raise exception 'Invalid return quantity'; end if;
    perform 1 from public.sale_items i where i.id=v_line.sale_item_id and i.sale_id=p_sale_id and i.product_id is not null for update;
    if not found then raise exception 'Sale item not found or not returnable'; end if;
    select i.quantity,i.line_total,coalesce(sum(r.quantity),0),coalesce(sum(r.refund_amount),0)
      into v_sold,v_line_total,v_previously_returned,v_prior_refund
      from public.sale_items i left join public.return_items r on r.sale_item_id=i.id
      where i.id=v_line.sale_item_id and i.sale_id=p_sale_id group by i.id;
    if v_previously_returned+v_line.quantity>v_sold then raise exception 'Return exceeds sold quantity'; end if;
    if v_previously_returned+v_line.quantity=v_sold then v_refund:=v_line_total-v_prior_refund;
    else v_refund:=round(v_line_total*v_line.quantity/v_sold,2); end if;
    v_total:=v_total+v_refund;
    if v_total>999999999999.99 then raise exception 'Return exceeds monetary limit'; end if;
  end loop;
  if v_sale.payment_method='cash' then
    select id into v_session from public.cash_sessions where opened_by=v_actor and closed_at is null for update;
    if v_session is null then raise exception 'Open a new cash session before a cash return'; end if;
    if private.cash_available(v_session)<v_total then raise exception 'Not enough cash for return'; end if;
  end if;
  insert into public.returns(sale_id,processed_by,reason,amount,idempotency_key)
    values(p_sale_id,v_actor,trim(p_reason),v_total,p_idempotency_key) returning id into v_return;
  for v_line in
    select (value->>'sale_item_id')::uuid sale_item_id,sum((value->>'quantity')::numeric) quantity
    from jsonb_array_elements(p_items) e(value) group by 1 order by 1
  loop
    perform 1 from public.sale_items i where i.id=v_line.sale_item_id and i.sale_id=p_sale_id and i.product_id is not null for update;
    select i.product_id,i.quantity,i.line_total,coalesce(sum(r.quantity),0),coalesce(sum(r.refund_amount),0)
      into v_product_id,v_sold,v_line_total,v_previously_returned,v_prior_refund
      from public.sale_items i left join public.return_items r on r.sale_item_id=i.id
      where i.id=v_line.sale_item_id and i.sale_id=p_sale_id group by i.id;
    if v_previously_returned+v_line.quantity=v_sold then v_refund:=v_line_total-v_prior_refund;
    else v_refund:=round(v_line_total*v_line.quantity/v_sold,2); end if;
    insert into public.return_items(return_id,sale_item_id,quantity,refund_amount) values(v_return,v_line.sale_item_id,v_line.quantity,v_refund);
    update public.products set stock=stock+v_line.quantity,updated_at=now() where id=v_product_id;
    insert into public.stock_movements(product_id,kind,quantity,reference_id,created_by,note)
      values(v_product_id,'return',v_line.quantity,p_sale_id,v_actor,trim(p_reason));
  end loop;
  if v_sale.payment_method='cash' then
    insert into public.cash_movements(session_id,kind,flow,payment_method,amount,reference_id,idempotency_key,created_by)
      values(v_session,'refund','outflow','cash',v_total,v_return,p_idempotency_key,v_actor);
  end if;
  if not exists(
    select 1 from public.sale_items i left join (select sale_item_id,sum(quantity) quantity from public.return_items group by sale_item_id) r on r.sale_item_id=i.id
    where i.sale_id=p_sale_id and coalesce(r.quantity,0)<i.quantity
  ) then
    perform set_config('app.rpc_operation','rpc_process_return',true);
    update public.sales set status='refunded' where id=p_sale_id;
  end if;
  perform private.finish_idempotency('rpc_process_return',p_idempotency_key,v_return);
  perform private.audit('sale_returned','returns',v_return,null,jsonb_build_object('sale_id',p_sale_id,'amount',v_total,'reason',trim(p_reason)));
  return v_return;
end;
$$;

create or replace function public.rpc_set_profile_role(p_profile_id uuid,p_role public.app_role,p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_before public.profiles%rowtype;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_role is distinct from 'owner' then raise exception 'Only the owner may manage roles'; end if;
  if p_role not in ('seller','admin') then raise exception 'This operation cannot create or transfer owner privileges'; end if;
  v_existing:=private.claim_idempotency('rpc_set_profile_role',p_idempotency_key,jsonb_build_object('profile_id',p_profile_id,'role',p_role));
  if v_existing is not null then return v_existing; end if;
  select * into v_before from public.profiles where id=p_profile_id for update;
  if not found or v_before.role='owner' then raise exception 'Profile not found or owner role is protected'; end if;
  update public.profiles set role=p_role where id=p_profile_id;
  perform private.finish_idempotency('rpc_set_profile_role',p_idempotency_key,p_profile_id);
  perform private.audit('profile_role_changed','profiles',p_profile_id,to_jsonb(v_before),jsonb_build_object('role',p_role));
  return p_profile_id;
end;
$$;

revoke all on function public.rpc_create_product(text,text,uuid,uuid,text,numeric,numeric,numeric,uuid) from public,anon;
revoke all on function public.rpc_update_product(uuid,text,uuid,uuid,text,numeric,boolean,uuid) from public,anon;
revoke all on function public.rpc_set_product_price(uuid,numeric,uuid) from public,anon;
revoke all on function public.rpc_adjust_stock(uuid,numeric,public.stock_movement_kind,text,uuid) from public,anon;
revoke all on function public.rpc_record_financial_entry(public.financial_entry_kind,text,text,numeric,text,uuid) from public,anon;
revoke all on function public.rpc_process_return(uuid,jsonb,text,uuid) from public,anon;
revoke all on function public.rpc_set_profile_role(uuid,public.app_role,uuid) from public,anon;
grant execute on function public.rpc_create_product(text,text,uuid,uuid,text,numeric,numeric,numeric,uuid) to authenticated;
grant execute on function public.rpc_update_product(uuid,text,uuid,uuid,text,numeric,boolean,uuid) to authenticated;
grant execute on function public.rpc_set_product_price(uuid,numeric,uuid) to authenticated;
grant execute on function public.rpc_adjust_stock(uuid,numeric,public.stock_movement_kind,text,uuid) to authenticated;
grant execute on function public.rpc_record_financial_entry(public.financial_entry_kind,text,text,numeric,text,uuid) to authenticated;
grant execute on function public.rpc_process_return(uuid,jsonb,text,uuid) to authenticated;
grant execute on function public.rpc_set_profile_role(uuid,public.app_role,uuid) to authenticated;

commit;
