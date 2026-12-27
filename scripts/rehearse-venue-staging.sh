#!/usr/bin/env bash
# Isolated CI PostgreSQL only. No external database, no credentials except disposable fixture.
set -euo pipefail
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=venue_staging_rehearsal
[[ "${CI:-}" == true && "${PGPASSWORD:-}" == fixture-only ]] || { echo 'Requires isolated CI fixture'; exit 2; }
createdb venue_staging_rehearsal
psql -v ON_ERROR_STOP=1 <<'SQL'
alter role service_role bypassrls;
create publication supabase_realtime;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
SQL
# Explicit inventory, including the two historical July 8 entries with the same version.
# Assert all branch SQL files are covered except the one named synthetic demo seed.
diff -u <(find supabase/migrations -maxdepth 1 -type f -name '*.sql' | sort | grep -v '/20260915010100_nlsa_soccer_demo_seed.sql$') supabase/checks/venue-staging-migration-manifest.txt
while IFS= read -r migration; do
 echo "Rehearsing $migration"
 psql -v ON_ERROR_STOP=1 -q -f "$migration"
done < supabase/checks/venue-staging-migration-manifest.txt
psql -v ON_ERROR_STOP=1 -q -f supabase/checks/venue-staging-browser-lockdown.sql
test "$(psql -v ON_ERROR_STOP=1 -qAt -f supabase/checks/venue-onboarding-staging-readiness.sql)" = PASS
psql -v ON_ERROR_STOP=1 -q -f tests/sql/venue-staging-real-schema-rehearsal.sql
echo 'Real migration chain and software-only gate passed (disposable CI database)'
