-- Fase 5.3.2.1: partial-return cancellation, income categories, >300 remote
-- ledger rows, correction history and Auth/Postgres user-operation recovery.
\set ON_ERROR_STOP on

set request.jwt.claims='{"role":"service_role"}';
set role service_role;
insert into auth.users(id,raw_user_meta_data) values('00000000-0000-0000-0000-000000000005','{"name":"Compensation fixture"}');
reset role;
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set role authenticated;
do $$
declare
  v_day date:=(now() at time zone 'America/Mexico_City')::date;
  v_before jsonb;v_after jsonb;v_delta numeric;
  v_op uuid;v_retry uuid;v_key uuid:='40000000-0000-0000-0000-000000000090';
  v_expense uuid;v_history record;v_i integer;v_id uuid;
begin
  v_before:=public.rpc_financial_summary(v_day,v_day);
  for v_i in 1..305 loop
    v_id:=public.rpc_record_financial_entry_v2('operating_expense','CI Bulk Movements',
      case when v_i=305 then 'REMOTE-FILTER-HIT-0305' else 'Bulk movement '||lpad(v_i::text,3,'0') end,
      1,'transfer',v_day,'PLB-BULK-'||lpad(v_i::text,3,'0'),'',gen_random_uuid());
    if v_i=305 then v_expense:=v_id; end if;
  end loop;
  v_after:=public.rpc_financial_summary(v_day,v_day);
  v_delta:=(v_after->>'operating_expenses')::numeric-(v_before->>'operating_expenses')::numeric;
  if v_delta<>305 then raise exception 'Summary did not aggregate 305 movements: delta %',v_delta; end if;
  if (select count(*) from public.financial_entries_effective where kind='operating_expense' and category='CI Bulk Movements')<>305 then
    raise exception 'Remote filtered result set does not contain all 305 test movements';
  end if;
  if (select count(*) from public.financial_entries_effective where kind='operating_expense' and category='CI Bulk Movements'
      and description='REMOTE-FILTER-HIT-0305')<>1 then raise exception 'Filtered record outside the first unfiltered page was not found'; end if;

  v_id:=public.rpc_record_financial_entry_v2('operating_expense','CI Receipt Audit','Original expense',2,'transfer',v_day,
    'PLB-AUDIT-ORIGINAL','https://example.test/receipt.pdf','40000000-0000-0000-0000-000000000091');
  perform public.rpc_correct_financial_entry(v_id,3,'CI Receipt Audit','Corrected expense',v_day,'Factual test correction',
    '40000000-0000-0000-0000-000000000092');
  select * into v_history from public.financial_entry_history where id=v_id;
  if v_history.original_amount<>2 or v_history.amount<>3 or v_history.original_description<>'Original expense'
     or v_history.description<>'Corrected expense' or v_history.receipt_url<>'https://example.test/receipt.pdf'
     or v_history.created_by is null or v_history.corrected_by is null or v_history.correction_reason<>'Factual test correction' then
    raise exception 'Financial audit history omitted original/corrected values, actors, reason, or receipt';
  end if;

  v_op:=public.rpc_begin_user_creation('compensation-test@example.test','Compensation Test','seller',v_key);
  v_retry:=public.rpc_begin_user_creation('compensation-test@example.test','Compensation Test','seller',v_key);
  if v_op is distinct from v_retry then raise exception 'Admin user request retry created a second request'; end if;
  perform public.rpc_update_user_creation(v_op,'00000000-0000-0000-0000-000000000005','auth_created',null);
  perform public.rpc_update_user_creation(v_op,'00000000-0000-0000-0000-000000000005','compensation_pending','Isolated compensation test');
end $$;
reset role;

-- Simulate Auth admin compensation by deleting the fictitious Auth user. Its
-- profile cascades, while the durable request/audit record remains for retry.
set request.jwt.claims='{"role":"service_role"}';
set role service_role;
delete from auth.users where id='00000000-0000-0000-0000-000000000005';
reset role;
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set role authenticated;
do $$
declare v_op uuid;v_state text;
begin
  select id into v_op from public.user_admin_operations where email='compensation-test@example.test';
  v_state:=public.rpc_update_user_creation(v_op,'00000000-0000-0000-0000-000000000005','compensated',null);
  if v_state<>'compensated' or exists(select 1 from public.profiles where id='00000000-0000-0000-0000-000000000005') then
    raise exception 'Compensation did not reconcile Auth and PostgreSQL';
  end if;
end $$;
reset role;

set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000003"}';
set role authenticated;
do $$
declare denied boolean:=false;
begin
  begin
    perform public.rpc_begin_user_creation('forbidden@example.test','Admin','seller','40000000-0000-0000-0000-000000000093');
  exception when others then
    if sqlerrm='Only the owner may administer accounts' then denied:=true;
    else raise; end if;
  end;
  if not denied then raise exception 'Administrator began owner-only account creation'; end if;
  if (select count(*) from public.user_admin_operations)<>0 then raise exception 'Non-owner read account operations'; end if;
end $$;
reset role;
