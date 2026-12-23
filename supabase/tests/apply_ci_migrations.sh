#!/usr/bin/env bash
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL required}"
export LC_ALL=C
mapfile -t migrations < <(find supabase/migrations -maxdepth 1 -type f -name '*.sql' | sort)
declare -A seen=()
for file in "${migrations[@]}"; do
  name=${file##*/}
  [[ $name =~ ^[0-9]{8}([0-9]{4})_.+\.sql$ ]] || { echo "Nombre inválido: $name" >&2; exit 1; }
  number=$((10#${BASH_REMATCH[1]}))
  [[ -z ${seen[$number]+x} ]] || { echo "Migración duplicada: $number" >&2; exit 1; }
  seen[$number]=$file
done
for ((i=1;i<=${#migrations[@]};i++)); do
  [[ -n ${seen[$i]+x} ]] || { echo "Falta migración $i" >&2; exit 1; }
  [[ ${migrations[$((i-1))]} == "${seen[$i]}" ]] || { echo "Orden histórico inválido: $i" >&2; exit 1; }
done
apply_migration() {
  echo "Applying $1"
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$1"
}
for i in 1 2; do apply_migration "${seen[$i]}"; done
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/seed_legacy_cost.sql
apply_migration "${seen[3]}"
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/verify_legacy_cost.sql
applied=3
for ((i=4;i<=${#migrations[@]};i++)); do
  apply_migration "${seen[$i]}"
  applied=$i
done
[[ $applied -eq ${#migrations[@]} ]] || { echo "Aplicación incompleta" >&2; exit 1; }
echo "Aplicadas $applied migraciones en orden"
