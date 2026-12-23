#!/usr/bin/env bash
set -euo pipefail
db="${DATABASE_URL:?DATABASE_URL is required}"
seller_a='00000000-0000-0000-0000-000000000002'
seller_b='00000000-0000-0000-0000-000000000004'
product='30000000-0000-0000-0000-000000000002'
set_claims() {
  local actor="$1"
  printf "select set_config('request.jwt.claims', json_build_object('role','authenticated','sub','%s')::text, false);" "$actor"
}
sell() {
  local actor="$1" key="$2"
  local payload
  payload=$(printf '[{"product_id":"%s","quantity":7}]' "$product")
  psql "$db" -v ON_ERROR_STOP=1 -Atc "$(set_claims "$actor") set role authenticated; select public.rpc_create_sale('$payload'::jsonb,'transfer','$key');" >/dev/null
}
psql "$db" -v ON_ERROR_STOP=1 -Atc "$(set_claims "$seller_a") set role authenticated; select public.rpc_open_cash(0,'50000000-0000-0000-0000-000000000011');" >/dev/null
psql "$db" -v ON_ERROR_STOP=1 -Atc "$(set_claims "$seller_b") set role authenticated; select public.rpc_open_cash(0,'50000000-0000-0000-0000-000000000012');" >/dev/null
sell "$seller_a" '50000000-0000-0000-0000-000000000001' & a=$!
sell "$seller_b" '50000000-0000-0000-0000-000000000002' & b=$!
wait "$a" || true
wait "$b" || true
remaining="$(psql "$db" -Atc "select stock from public.products where id='$product'")"
completed="$(psql "$db" -Atc "select count(*) from public.sales where status='completed' and total=105 and cashier_id in ('$seller_a','$seller_b')")"
[[ "$remaining" == "3.000" && "$completed" == "1" ]] || { echo "Concurrency invariant failed: stock=$remaining completed=$completed"; exit 1; }
