-- Phase 5.3.2 isolated database acceptance: service cost snapshots, partial returns,
-- financial classification, correction audit, idempotency and post-close snapshots.
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000003"}';
set role authenticated;
do $$
declare
  v_service uuid;
  v_sale uuid;
  v_item uuid;
  v_return uuid;
  v_return_retry uuid;
  v_first_cash uuid;
  v_snapshot jsonb;
  v_stock numeric;
  v_expense uuid;
  v_corrected uuid;
  v_entry_id uuid;
  v_unknown_service uuid;
begin
  v_first_cash:=public.rpc_open_cash(1000,'40000000-0000-0000-0000-000000000041');
  v_service:=public.rpc_save_service(null,'PH532-COPY','Copia de prueba',10,true,2.5,'Papel y tóner','40000000-0000-0000-0000-000000000042');
  v_sale:=public.rpc_create_service_sale(jsonb_build_array(jsonb_build_object('service_id',v_service,'quantity',2)),'cash','40000000-0000-0000-0000-000000000043');
  select id into v_item from public.sale_items where sale_id=v_sale;
  if (select unit_cost from public.sale_items where id=v_item)<>2.5
     or not (select service_cost_known from public.sale_items where id=v_item) then
    raise exception 'Service sale did not snapshot known direct cost';
  end if;
  perform public.rpc_save_service(v_service,'PH532-COPY','Copia de prueba',12,true,3.5,'New cost','40000000-0000-0000-0000-000000000044');
  if (select unit_cost from public.sale_items where id=v_item)<>2.5 then raise exception 'Service cost edit changed historical sale'; end if;
  select stock into v_stock from public.products where id='30000000-0000-0000-0000-000000000001';
  perform public.rpc_close_cash(v_first_cash,1020,'40000000-0000-0000-0000-000000000045');
  select close_snapshot into v_snapshot from public.cash_sessions where id=v_first_cash;
  if v_snapshot->>'expected_amount'<>'1020.00' then raise exception 'Service sale is absent from cash snapshot'; end if;

  perform public.rpc_open_cash(20,'40000000-0000-0000-0000-000000000046');
  v_return:=public.rpc_process_service_return(v_sale,v_item,1,'Devolución parcial de servicio','40000000-0000-0000-0000-000000000047');
  v_return_retry:=public.rpc_process_service_return(v_sale,v_item,1,'Devolución parcial de servicio','40000000-0000-0000-0000-000000000047');
  if v_return is distinct from v_return_retry then raise exception 'Service return was not idempotent'; end if;
  if (select count(*) from public.return_items where return_id=v_return)<>1 then raise exception 'Duplicate service return created extra lines'; end if;
  if (select stock from public.products where id='30000000-0000-0000-0000-000000000001') is distinct from v_stock then raise exception 'Service refund changed merchandise inventory'; end if;
  if (select close_snapshot from public.cash_sessions where id=v_first_cash) is distinct from v_snapshot then raise exception 'Post-close service refund changed historical snapshot'; end if;

  perform public.rpc_record_financial_entry_v2('capital_contribution','Aportación del propietario','Aportación ficticia',2000,'cash',(now() at time zone 'America/Mexico_City')::date,'PH532-CAP','','40000000-0000-0000-0000-000000000048');
  v_expense:=public.rpc_record_financial_entry_v2('operating_expense','Electricidad','Gasto prueba',20,'cash',(now() at time zone 'America/Mexico_City')::date,'PH532-EXP','','40000000-0000-0000-0000-000000000049');
  perform public.rpc_record_financial_entry_v2('owner_withdrawal','Retiro personal','Retiro prueba',100,'cash',(now() at time zone 'America/Mexico_City')::date,'PH532-WD','','40000000-0000-0000-0000-000000000050');
  perform public.rpc_record_financial_entry_v2('equipment_investment','Impresoras','Inversión prueba',300,'cash',(now() at time zone 'America/Mexico_City')::date,'PH532-EQ','','40000000-0000-0000-0000-000000000051');
  if (select count(*) from public.financial_entries where kind='operating_expense' and description='Gasto prueba')<>1 then raise exception 'Financial movement duplicated'; end if;
  if (select count(*) from public.financial_entries where description in ('Aportación ficticia','Retiro prueba','Inversión prueba') and kind='operating_expense')<>0 then raise exception 'Capital or equipment incorrectly classified as operating expense'; end if;
  v_corrected:=public.rpc_correct_financial_entry(v_expense,15,'Electricidad','Gasto corregido',(now() at time zone 'America/Mexico_City')::date,'Corrección de importe','40000000-0000-0000-0000-000000000052');
  if (select amount from public.financial_entries where id=v_expense)<>20 then raise exception 'Original financial entry was mutated'; end if;
  if (select amount from public.financial_entries_effective where id=v_expense)<>15 then raise exception 'Effective financial projection missed correction'; end if;
  if (select count(*) from public.financial_entry_corrections where original_entry_id=v_expense)<>1 then raise exception 'Correction audit missing'; end if;
  if (select count(*) from public.cash_movements where reference_id=v_corrected)<>1 then raise exception 'Cash correction movement missing'; end if;
  v_unknown_service:=public.rpc_save_service(null,'PH532-UNKNOWN','Servicio ficticio sin costo',5,true,null,'Costo no definido','40000000-0000-0000-0000-000000000059');
  perform public.rpc_create_service_sale(jsonb_build_array(jsonb_build_object('service_id',v_unknown_service,'quantity',1)),'cash','40000000-0000-0000-0000-000000000060');

end $$;
reset role;

set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000002"}';
set role authenticated;
do $$
declare denied boolean:=false; v_costs integer;
begin
 select count(*) into v_costs from public.service_cost_settings;
 if v_costs<>0 then raise exception 'Seller can read direct service costs'; end if;
 begin
  perform public.rpc_record_financial_entry_v2('operating_expense','Otros','No autorizado',1,'cash',(now() at time zone 'America/Mexico_City')::date,'','','40000000-0000-0000-0000-000000000053');
 exception when others then denied:=true;
 end;
 if not denied then raise exception 'Seller registered a financial entry'; end if;
end $$;
reset role;

set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set role authenticated;
do $$
begin
 perform public.rpc_set_profile_role('00000000-0000-0000-0000-000000000004','seller','40000000-0000-0000-0000-000000000054');
 perform public.rpc_set_profile_active('00000000-0000-0000-0000-000000000004',false,'40000000-0000-0000-0000-000000000055');
 if (select role from public.profiles where id='00000000-0000-0000-0000-000000000004')<>'inactive' then raise exception 'Account was not disabled at database level'; end if;
end $$;
reset role;

set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000004"}';
set role authenticated;
do $$
declare denied boolean:=false;
begin
 begin
  perform public.rpc_open_cash(0,'40000000-0000-0000-0000-000000000056');
 exception when others then denied:=true;
 end;
 if not denied then raise exception 'Inactive account used an existing JWT to open cash'; end if;
end $$;
reset role;

set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set role authenticated;
select public.rpc_set_profile_active('00000000-0000-0000-0000-000000000004',true,'40000000-0000-0000-0000-000000000057');
do $$ begin
 if (select role from public.profiles where id='00000000-0000-0000-0000-000000000004')<>'seller' then raise exception 'Reactivation did not restore prior role'; end if;
end $$;
reset role;

set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000003"}';
set role authenticated;
do $$
declare denied boolean:=false;
begin
 begin
  perform public.rpc_set_profile_active('00000000-0000-0000-0000-000000000002',false,'40000000-0000-0000-0000-000000000058');
 exception when others then denied:=true;
 end;
 if not denied then raise exception 'Administrator disabled an account'; end if;
end $$;
reset role;

-- Phase 5.3.2.1: reporting reads are role-bound and do not mutate accounting history.
set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set role authenticated;
do $$
declare r jsonb; d date := (now() at time zone 'America/Mexico_City')::date;
begin
 r:=public.rpc_financial_summary(d,d);
 if r->>'timezone'<>'America/Mexico_City' or r->>'from_date'<>d::text or r->>'to_date'<>d::text then raise exception 'Financial summary period or timezone is incorrect'; end if;
 if (r->>'unknown_service_cost_lines')::bigint<1 then raise exception 'Unknown service cost line was not detected'; end if;
 if (r->'cost_of_goods_sold' is distinct from 'null'::jsonb or r->'gross_profit' is distinct from 'null'::jsonb
     or r->'net_administrative_profit' is distinct from 'null'::jsonb or r->'gross_margin_percent' is distinct from 'null'::jsonb
     or r->'net_margin_percent' is distinct from 'null'::jsonb) then raise exception 'Unknown service costs were reported as known profitability'; end if;
 if r->>'inventory_cost_current' is null or r->>'net_cash_flow' is null then raise exception 'Financial summary omitted inventory or cash flow'; end if;
 if (r->>'unknown_service_cost_lines')::bigint<0 then raise exception 'Unknown service cost count is invalid'; end if;
end $$;
reset role;

set request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000002"}';
set role authenticated;
do $$
declare denied boolean:=false; d date := (now() at time zone 'America/Mexico_City')::date;
begin
 begin perform public.rpc_financial_summary(d,d);
 exception when insufficient_privilege then denied:=true;
 end;
 if not denied then raise exception 'Seller accessed administrative financial aggregates'; end if;
end $$;
reset role;
