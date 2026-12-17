begin;

-- Absence alone cannot rule out a request still in flight. Retiring a key
-- competes for the same unique tuple as the write, so either the committed
-- receipt wins or any delayed attempt with that key is permanently rejected.
create function public.rpc_recover_write(
  p_operation text, p_key uuid, p_retire boolean default false
) returns jsonb
language plpgsql security definer
set search_path=pg_catalog, public, private, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role := public.current_app_role();
  v_result uuid;
  v_payload jsonb;
  v_retired constant jsonb := '{"recovery_retired":true}'::jsonb;
begin
  if v_actor is null or not public.is_active_business_account() then
    raise exception 'Active commercial account required' using errcode='42501';
  end if;
  if p_operation is null or p_key is null or p_retire is null or p_operation not in (
    'rpc_create_sale','rpc_create_service_sale','rpc_cancel_sale','rpc_process_return',
    'rpc_process_service_return','rpc_open_cash','rpc_close_cash','rpc_receive_purchase',
    'rpc_receive_purchase_packages','rpc_adjust_stock','rpc_record_financial_entry',
    'rpc_record_financial_entry_v2','rpc_correct_financial_entry'
  ) then
    raise exception 'Invalid operation identifier' using errcode='22023';
  end if;
  if v_role='seller' and p_operation in (
    'rpc_receive_purchase','rpc_receive_purchase_packages','rpc_adjust_stock',
    'rpc_record_financial_entry','rpc_record_financial_entry_v2','rpc_correct_financial_entry'
  ) then
    raise exception 'Administrative permission required' using errcode='42501';
  end if;

  if p_retire then
    insert into private.idempotency_requests(actor_id,operation,idempotency_key,payload)
    values(v_actor,p_operation,p_key,v_retired)
    on conflict(actor_id,operation,idempotency_key) do nothing;
  end if;

  select result_id,payload into v_result,v_payload
  from private.idempotency_requests
  where actor_id=v_actor and operation=p_operation and idempotency_key=p_key;

  if v_result is not null then
    return jsonb_build_object('status','confirmed','id',v_result);
  end if;
  if v_payload=v_retired then
    return jsonb_build_object('status','rejected');
  end if;
  return jsonb_build_object('status','unknown');
end;
$$;
revoke all on function public.rpc_recover_write(text,uuid,boolean) from public,anon;
grant execute on function public.rpc_recover_write(text,uuid,boolean) to authenticated;
commit;
