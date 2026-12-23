#!/usr/bin/env bash
set -euo pipefail
: "${SUPABASE_TEST_DB_URL:?Local test database required}"
case "$SUPABASE_TEST_DB_URL" in
  *'@127.0.0.1:'*|*'@localhost:'*) ;;
  *) echo 'Local database required' >&2; exit 1 ;;
esac
query() { psql "$SUPABASE_TEST_DB_URL" -XqAt -v ON_ERROR_STOP=1 -c "$1"; }
run_id=$(query "insert into private.report_export_runs(actor_id,expires_at) values(gen_random_uuid(),now()-interval '1 minute') returning id")
[[ $run_id =~ ^[0-9a-f-]{36}$ ]]
cleanup_fixture() { query "delete from private.report_export_runs where id='$run_id'" >/dev/null || true; }
trap cleanup_fixture EXIT
query "insert into private.report_export_rows values('$run_id',1,gen_random_uuid(),'{\"test\":true}')" >/dev/null
# No export RPC is called after inserting the fixture.
for attempt in {1..90}; do
  remaining=$(query "select count(*) from private.report_export_runs where id='$run_id'")
  if [[ $remaining == 0 ]]; then
    [[ $(query "select count(*) from private.report_export_rows where run_id='$run_id'") == 0 ]]
    echo 'Scheduled cleanup removed the expired snapshot and its rows'
    exit 0
  fi
  sleep 1
done
echo 'Scheduled cleanup did not run within 90 seconds' >&2
exit 1
