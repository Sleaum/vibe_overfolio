#!/bin/sh
# Démarrage d'Alertmanager : écrit sa configuration à partir du .env, puis le lance.
#
# Alertmanager ne lit pas les variables d'environnement : la configuration est écrite dans /tmp (dans le conteneur
# seulement, lisible par lui seul), jamais affichée. Destinataires possibles, l'un, l'autre ou les deux :
#   mail      ALERT_EMAIL_TO, ALERT_SMTP_HOST (hôte:port, ex. smtp.gmail.com:587), ALERT_SMTP_FROM,
#             ALERT_SMTP_USER, ALERT_SMTP_PASSWORD (mot de passe d'application) ;
#   Telegram  ALERT_TELEGRAM_BOT_TOKEN, ALERT_TELEGRAM_CHAT_ID (nombre).
# Sans aucun des deux, les alertes restent visibles dans Grafana et Alertmanager, sans notification.
set -eu
umask 077
CONFIG=/tmp/alertmanager.yml

# Valeur entre apostrophes YAML (une apostrophe s'écrit '')
quote() { printf "'%s'" "$(printf '%s' "$1" | sed "s/'/''/g")"; }

email=""
if [ -n "${ALERT_EMAIL_TO:-}" ] && [ -n "${ALERT_SMTP_HOST:-}" ]; then
  email=1
fi
telegram=""
if [ -n "${ALERT_TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${ALERT_TELEGRAM_CHAT_ID:-}" ]; then
  case "$ALERT_TELEGRAM_CHAT_ID" in
    -[0-9]*|[0-9]*) telegram=1 ;;
    *) echo "ALERT_TELEGRAM_CHAT_ID doit être un nombre : notifications Telegram désactivées" >&2 ;;
  esac
fi

{
  echo "global:"
  echo "  resolve_timeout: 5m"
  if [ -n "$email" ]; then
    echo "  smtp_smarthost: $(quote "$ALERT_SMTP_HOST")"
    echo "  smtp_from: $(quote "${ALERT_SMTP_FROM:-$ALERT_EMAIL_TO}")"
    echo "  smtp_auth_username: $(quote "${ALERT_SMTP_USER:-}")"
    echo "  smtp_auth_password: $(quote "${ALERT_SMTP_PASSWORD:-}")"
    echo "  smtp_require_tls: true"
  fi
  echo "templates:"
  echo "  - /etc/alertmanager/templates/*.tmpl"
  echo "route:"
  echo "  receiver: notifications"
  echo "  group_by: [alertname]"
  echo "  group_wait: 30s"
  echo "  group_interval: 5m"
  echo "  repeat_interval: 4h"
  echo "receivers:"
  echo "  - name: notifications"
  if [ -n "$email" ]; then
    echo "    email_configs:"
    echo "      - to: $(quote "$ALERT_EMAIL_TO")"
    echo "        send_resolved: true"
    echo "        headers:"
    echo "          Subject: '{{ template \"overfolio.title\" . }}'"
    echo "        html: ''"
    echo "        text: '{{ template \"overfolio.text\" . }}'"
  fi
  if [ -n "$telegram" ]; then
    echo "    telegram_configs:"
    echo "      - bot_token: $(quote "$ALERT_TELEGRAM_BOT_TOKEN")"
    echo "        chat_id: $ALERT_TELEGRAM_CHAT_ID"
    echo "        send_resolved: true"
    echo "        parse_mode: ''"
    echo "        message: '{{ template \"overfolio.text\" . }}'"
  fi
} > "$CONFIG"

[ -n "$email" ] && echo "Alertes envoyées par mail"
[ -n "$telegram" ] && echo "Alertes envoyées sur Telegram"
[ -z "$email$telegram" ] && echo "Aucune notification réglée (ALERT_EMAIL_TO ou ALERT_TELEGRAM_BOT_TOKEN) : alertes visibles dans Grafana seulement"

exec /bin/alertmanager --config.file="$CONFIG" --storage.path=/alertmanager "$@"
