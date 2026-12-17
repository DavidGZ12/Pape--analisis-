\set ON_ERROR_STOP on
begin;
set local request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set local role authenticated;
do $$
declare r jsonb; page1 jsonb; page2 jsonb; again jsonb; run_id uuid; amount numeric;
begin
 r:=public.rpc_create_report_export('inventory',null,null,null,null,'PENCIL');
 run_id:=(r->>'id')::uuid;
 if (r->>'count')::integer<2 then raise exception 'Filtered inventory count mismatch'; end if;
 page1:=public.rpc_read_report_export(run_id,0,1);
 page2:=public.rpc_read_report_export(run_id,1,1);
 again:=public.rpc_read_report_export(run_id,0,1);
 if jsonb_array_length(page1)<>1 or jsonb_array_length(page2)<>1 or page1<>again
    or page1->0->>'id'>=page2->0->>'id' then raise exception 'Snapshot paging or ordering failed'; end if;
 if public.rpc_read_report_export(run_id,(r->>'count')::bigint,1)<>'[]'::jsonb then raise exception 'Page boundary failed'; end if;
 perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000003"}',true);
 begin
   perform public.rpc_read_report_export(run_id,0,1);
   raise exception 'Cross-account read accepted';
 exception when insufficient_privilege then null; end;
 if public.rpc_release_report_export(run_id) then raise exception 'Cross-account release accepted'; end if;
 perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000002"}',true);
 begin
   perform public.rpc_create_report_export('inventory');
   raise exception 'Seller export accepted';
 exception when insufficient_privilege then null; end;
 begin
   perform public.rpc_recover_write('rpc_receive_purchase',gen_random_uuid(),true);
   raise exception 'Seller receipt accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}',true);
 if not public.rpc_release_report_export(run_id) then raise exception 'Release failed'; end if;
 begin
   perform public.rpc_read_report_export(run_id,0,1);
   raise exception 'Released snapshot readable';
 exception when insufficient_privilege then null; end;
 begin
   perform public.rpc_create_report_export('invalid');
   raise exception 'Unknown module accepted';
 exception when invalid_parameter_value then null; end;
 r:=public.rpc_recover_write('rpc_create_sale','53400000-0000-4000-8000-000000000001',true);
 again:=public.rpc_recover_write('rpc_create_sale','53400000-0000-4000-8000-000000000001',true);
 if r->>'status'<>'rejected' or r<>again then raise exception 'Recovery idempotency failed'; end if;
 r:=public.rpc_create_report_export('sale-lines');
 run_id:=(r->>'id')::uuid;
 select coalesce(sum((x->>'line_total')::numeric),0) into amount
 from jsonb_array_elements(public.rpc_read_report_export(run_id,0,500)) x;
 if (r->>'count')::integer<=500 and amount is distinct from (r->>'amount_total')::numeric then
   raise exception 'Financial reconciliation failed';
 end if;
 perform public.rpc_release_report_export(run_id);
end $$;
-- A committed source change after capture must not alter the stored page.
select public.rpc_create_report_export('inventory',null,null,null,null,'PENCIL-1')->>'id' as snapshot_id \gset
select public.rpc_read_report_export(:'snapshot_id',0,1)::text as original_page \gset
reset role;
update public.products set name='Nombre modificado durante exportación'
where id='30000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('plb.test.original_page', :'original_page',true);
select set_config('plb.test.snapshot_id', :'snapshot_id',true);
do $$
begin
 if public.rpc_read_report_export(current_setting('plb.test.snapshot_id')::uuid,0,1)
    <>current_setting('plb.test.original_page')::jsonb then
   raise exception 'Source change altered captured page';
 end if;
 perform public.rpc_release_report_export(current_setting('plb.test.snapshot_id')::uuid);
end $$;
rollback;
