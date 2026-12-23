\set ON_ERROR_STOP on
begin;
do $$
declare expired uuid; active uuid; n integer;
begin
 if not exists(select 1 from cron.job j where j.jobname='plb-expired-report-exports' and j.active) then
   raise exception 'Cleanup schedule missing';
 end if;
 if has_function_privilege('authenticated','private.cleanup_expired_report_exports()','execute')
    or has_function_privilege('anon','private.cleanup_expired_report_exports()','execute') then
   raise exception 'Cleanup accessible to API roles';
 end if;
 insert into private.report_export_runs(actor_id,expires_at) values(gen_random_uuid(),now()-interval '1 minute') returning id into expired;
 insert into private.report_export_rows values(expired,1,gen_random_uuid(),'{"test":true}');
 insert into private.report_export_runs(actor_id) values(gen_random_uuid()) returning id into active;
 n:=private.cleanup_expired_report_exports();
 if n<>1 or exists(select 1 from private.report_export_runs where id=expired)
    or exists(select 1 from private.report_export_rows where run_id=expired)
    or not exists(select 1 from private.report_export_runs where id=active) then
   raise exception 'Expiry cleanup or active snapshot preservation failed';
 end if;
end $$;
rollback;
