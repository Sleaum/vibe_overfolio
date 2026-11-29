#!/bin/sh
# Sauvegarde quotidienne de la base (service `backup` de docker-compose.yml).
#
# Toutes les heures, vérifie qu'une sauvegarde du jour existe ; sinon la fait : la première au démarrage du
# service, puis une par jour (date UTC). Garde BACKUP_KEEP_DAYS jours (14 par défaut) dans ./backups.
# Format « custom » de pg_dump (compressé) : à restaurer avec pg_restore (voir README, « Sauvegardes »).
# Les fichiers ne sont lisibles que par leur propriétaire : ils contiennent tout le patrimoine.
set -u
umask 077

DIR=${BACKUP_DIR:-/backups}
KEEP_DAYS=${BACKUP_KEEP_DAYS:-14}
export PGHOST=${PGHOST:-db} PGPORT=${PGPORT:-5432} PGPASSWORD="${POSTGRES_PASSWORD:-}"

backup_once() {
  file="$DIR/overfolio-$(date -u +%F).dump"
  [ -s "$file" ] && return 0
  if pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --file="$file.tmp"; then
    mv "$file.tmp" "$file"
    echo "$(date -u +%FT%TZ) sauvegarde : $(basename "$file") ($(du -h "$file" | cut -f1))"
    # Ne garde que les KEEP_DAYS dernières sauvegardes (au moins la plus récente)
    ls -1t "$DIR"/overfolio-*.dump 2>/dev/null | tail -n +"$((KEEP_DAYS + 1))" | while read -r old; do
      rm -f "$old" && echo "$(date -u +%FT%TZ) supprimée : $(basename "$old")"
    done
  else
    rm -f "$file.tmp"
    echo "$(date -u +%FT%TZ) ÉCHEC de la sauvegarde (nouvel essai dans une heure)" >&2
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
