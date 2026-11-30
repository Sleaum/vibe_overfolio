#!/bin/sh
# Service ponctuel db-monitoring (docker-compose.monitoring.yml), relancé à chaque démarrage, sans effet s'il n'y a
# rien à changer :
#   - utilisateur overfolio_monitor pour postgres_exporter : rôle pg_monitor (statistiques seulement, aucune donnée
#     du patrimoine), transactions en lecture seule, mot de passe POSTGRES_MONITOR_PASSWORD du .env ;
#   - extension pg_stat_statements (requêtes lentes), chargée par la commande de db du même fichier.
# Le mot de passe passe par une variable de psql, jamais dans la commande ni dans le journal.
set -eu
export PGHOST=${PGHOST:-db} PGPORT=${PGPORT:-5432} PGPASSWORD="${POSTGRES_PASSWORD}"

psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v monitor_password="$POSTGRES_MONITOR_PASSWORD" -v database="$POSTGRES_DB" <<'SQL'
SELECT 'CREATE ROLE overfolio_monitor LOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'overfolio_monitor')
\gexec
ALTER ROLE overfolio_monitor WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION CONNECTION LIMIT 3
  PASSWORD :'monitor_password';
ALTER ROLE overfolio_monitor SET default_transaction_read_only = on;
GRANT pg_monitor TO overfolio_monitor;
GRANT CONNECT ON DATABASE :"database" TO overfolio_monitor;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
SQL
echo "Utilisateur de surveillance overfolio_monitor prêt (lecture seule)"
