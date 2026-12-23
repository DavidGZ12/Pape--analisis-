begin;

-- Supabase Cron runs this maintenance in the database even when no clients return.
create extension if not exists pg_cron with schema pg_catalog;

create function private.cleanup_expired_report_exports()
returns integer language plpgsql security definer
set search_path=pg_catalog,private,pg_temp as $$
declare removed integer;
begin
  -- Avoid competing with export admission and its opportunistic cleanup.
  if not pg_try_advisory_xact_lock(534045) then return 0; end if;
  with expired as (
    select id from private.report_export_runs
    where expires_at<=now() order by expires_at,id limit 2 for update skip locked
  )
  delete from private.report_export_runs r using expired e where r.id=e.id;
  get diagnostics removed=row_count;
  return removed;
end;
$$;
revoke all on function private.cleanup_expired_report_exports() from public,anon,authenticated;

select cron.schedule('plb-expired-report-exports','* * * * *',
  'select private.cleanup_expired_report_exports()');
commit;
