#!/bin/bash
# * Aplica las migraciones y el seed en un Postgres común (sin Supabase) y corre ahí los mismos tests pgTAP.
# * Uso: npm run test:db:postgres (necesita Docker; no toca la base de Supabase local).
set -euo pipefail
cd "$(dirname "$0")/../.."

readonly IMAGE=postgres:17
readonly NAME=comunitara-postgres-comun
readonly SUPABASE_DB=supabase_db_comunitara

cleanup() { docker rm -f "$NAME" > /dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup
docker run -d --name "$NAME" -e POSTGRES_HOST_AUTH_METHOD=trust \
  -v "$PWD/supabase:/repo/supabase:ro" -v "$PWD/scripts/postgres-comun:/repo/scripts:ro" "$IMAGE" > /dev/null

# * pgTAP es solo SQL: se copia del contenedor de Supabase si está arriba. Si no, se instala con apt.
extensions=$(docker exec "$NAME" pg_config --sharedir)/extension
if docker exec "$SUPABASE_DB" true 2> /dev/null; then
  source=$(docker exec "$SUPABASE_DB" pg_config --sharedir)/extension
  docker exec "$SUPABASE_DB" sh -c "cd $source && tar -chf - pgtap*" | docker exec -i "$NAME" tar -xf - -C "$extensions"
else
  docker exec "$NAME" sh -c 'apt-get update -qq && apt-get install -y -qq postgresql-17-pgtap' > /dev/null
fi

docker exec -i "$NAME" bash -s <<'INSIDE'
set -euo pipefail
# * La imagen parte dos veces (crea la base y se reinicia): solo la definitiva escucha por TCP.
for _ in $(seq 1 60); do pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 0.5; done
psql -qX -U postgres -c 'create database app' -c 'alter database app set search_path = "$user", public, extensions'
export PGOPTIONS='-c client_min_messages=warning'
run() { psql -qX -U postgres -d app -v ON_ERROR_STOP=1 "$@"; }

run -f /repo/scripts/compatibilidad.sql
count=0
for file in /repo/supabase/migrations/*.sql; do
  # * pg_cron y pg_net no existen aquí: los reemplaza compatibilidad.sql.
  sed -E '/^create extension if not exists (pg_cron|pg_net) /d' "$file" | run -1 -f - > /dev/null ||
    { echo "✘ No se aplica en un Postgres común: $(basename "$file")"; exit 1; }
  count=$((count + 1))
done
echo "Migraciones aplicadas: $count"
run -f /repo/supabase/seed.sql > /dev/null
run -c 'create extension pgtap with schema extensions'

passed=0
failed=0
for file in /repo/supabase/tests/database/*.test.sql; do
  output=$(psql -qXAt -U postgres -d app -f "$file" 2>&1) || true
  planned=$(grep -oE '^1\.\.[0-9]+' <<< "$output" | cut -d. -f3 || true)
  ok=$(grep -cE '^ok ' <<< "$output" || true)
  passed=$((passed + ok))
  # * Cuenta también los que no llegaron a correr por un error de SQL.
  if [ -z "$planned" ] || [ "$ok" != "$planned" ] || grep -qE '^not ok |ERROR:' <<< "$output"; then
    failed=$((failed + 1))
    echo "✘ $(basename "$file"): $ok de ${planned:-?}"
    grep -E '^not ok |^# |ERROR:' <<< "$output" | grep -v 'current transaction is aborted' | head -10 || true
  fi
done
echo "Tests: $passed pasaron, $failed archivos con fallas"
[ "$failed" -eq 0 ] && [ "$passed" -gt 0 ]
INSIDE
