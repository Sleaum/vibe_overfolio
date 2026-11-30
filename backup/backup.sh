#!/bin/sh
# Sauvegarde quotidienne de la base (service `backup` de docker-compose.yml).
#
# Toutes les heures, vérifie qu'une sauvegarde du jour existe ; sinon la fait : la première au démarrage du
# service, puis une par jour (date UTC). Garde BACKUP_KEEP_DAYS jours (14 par défaut) dans ./backups.
# Format « custom » de pg_dump (compressé) : à restaurer avec pg_restore (voir README, « Sauvegardes »).
# Les fichiers ne sont lisibles que par leur propriétaire : ils contiennent tout le patrimoine.
#
# Surveillance (docker-compose.monitoring.yml) : avec BACKUP_METRICS_FILE, écrit après chaque passage l'heure et la
# taille de la sauvegarde la plus récente, et si le dernier essai a réussi, dans un fichier lu par node_exporter
# (alerte « aucune sauvegarde depuis 26 h »). Ce fichier ne contient que ces nombres.
set -u
umask 077

DIR=${BACKUP_DIR:-/backups}
KEEP_DAYS=${BACKUP_KEEP_DAYS:-14}
export PGHOST=${PGHOST:-db} PGPORT=${PGPORT:-5432} PGPASSWORD="${POSTGRES_PASSWORD:-}"

# Fichier de métriques pour node_exporter (collecteur textfile) : écrit d'un coup (fichier temporaire puis
# renommé), lisible par tous (node_exporter ne tourne pas en root). $1 : 1 si le dernier essai a réussi, 0 sinon.
write_metrics() {
  [ -n "${BACKUP_METRICS_FILE:-}" ] || return 0
  latest=$(ls -1t "$DIR"/overfolio-*.dump 2>/dev/null | head -n 1)
  tmp="$BACKUP_METRICS_FILE.$$"
  {
    echo "# HELP overfolio_backup_last_attempt_ok 1 si le dernier essai de sauvegarde a réussi (ou n'avait rien à faire)."
    echo "# TYPE overfolio_backup_last_attempt_ok gauge"
    echo "overfolio_backup_last_attempt_ok $1"
    if [ -n "$latest" ]; then
      echo "# HELP overfolio_backup_last_success_timestamp_seconds Heure de la sauvegarde la plus récente (secondes Unix)."
      echo "# TYPE overfolio_backup_last_success_timestamp_seconds gauge"
      echo "overfolio_backup_last_success_timestamp_seconds $(stat -c %Y "$latest")"
      echo "# HELP overfolio_backup_last_size_bytes Taille de la sauvegarde la plus récente."
      echo "# TYPE overfolio_backup_last_size_bytes gauge"
      echo "overfolio_backup_last_size_bytes $(stat -c %s "$latest")"
    fi
  } > "$tmp" && chmod 644 "$tmp" && mv "$tmp" "$BACKUP_METRICS_FILE"
}

backup_once() {
  file="$DIR/overfolio-$(date -u +%F).dump"
  if [ -s "$file" ]; then
    write_metrics 1
    return 0
  fi
  if pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --file="$file.tmp"; then
    mv "$file.tmp" "$file"
    echo "$(date -u +%FT%TZ) sauvegarde : $(basename "$file") ($(du -h "$file" | cut -f1))"
    # Ne garde que les KEEP_DAYS dernières sauvegardes (au moins la plus récente)
    ls -1t "$DIR"/overfolio-*.dump 2>/dev/null | tail -n +"$((KEEP_DAYS + 1))" | while read -r old; do
      rm -f "$old" && echo "$(date -u +%FT%TZ) supprimée : $(basename "$old")"
    done
    write_metrics 1
  else
    rm -f "$file.tmp"
    echo "$(date -u +%FT%TZ) ÉCHEC de la sauvegarde (nouvel essai dans une heure)" >&2
    write_metrics 0
  fi
}

mkdir -p "$DIR"
if [ "${1:-}" = "--once" ]; then
  backup_once
  exit 0
fi
while true; do
  backup_once
  sleep 3600
done
