#!/bin/sh
# Démarrage de Prometheus : écrit les cibles qui dépendent de HTTPS, puis lance Prometheus avec ses options.
#   DOMAIN, GRAFANA_DOMAIN : posés par docker-compose.monitoring-https.yml (Caddy, certificats) ; vides sinon.
set -eu
mkdir -p /tmp/targets

if [ -n "${DOMAIN:-}" ] && [ -n "${GRAFANA_DOMAIN:-}" ]; then
  printf '[{"targets": ["caddy:2020"]}]\n' > /tmp/targets/caddy.json
  # Dans le réseau Docker, les deux noms mènent à Caddy (alias de docker-compose.monitoring-https.yml) : la sonde
  # lit le vrai certificat sans sortir sur Internet (pas besoin que la box sache renvoyer vers elle-même)
  printf '[{"targets": ["https://%s", "https://%s/api/health"]}]\n' "$DOMAIN" "$GRAFANA_DOMAIN" > /tmp/targets/https.json
else
  echo '[]' > /tmp/targets/caddy.json
  echo '[]' > /tmp/targets/https.json
fi

exec /bin/prometheus "$@"
