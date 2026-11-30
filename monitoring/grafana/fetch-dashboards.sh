#!/bin/sh
# Tableaux de bord de référence de grafana.com, téléchargés dans le dossier $1 (volume grafana_reference) par le
# service grafana-dashboards de docker-compose.monitoring.yml. Sans effet pour un tableau déjà téléchargé à la même
# révision. Sans accès à grafana.com, Grafana démarre quand même, sans eux (avertissement dans le journal).
#
# Révisions fixées ici (voir README, « Surveillance ») : pour en changer, modifier la ligne puis relancer
#   docker compose up -d grafana-dashboards && docker compose restart grafana
# Une révision qui n'existe plus est remplacée par la dernière publiée. versions.txt (dans le volume) note, pour
# chaque tableau : identifiant, révision demandée, révision téléchargée, fichier.
set -u
OUT=${1:-/out}
API=https://grafana.com/api/dashboards

# identifiant  révision  fichier
DASHBOARDS="
1860 37 node-exporter-full
14282 1 cadvisor
9628 7 postgresql
12708 1 nginx
"

mkdir -p "$OUT"
: > "$OUT/versions.tmp"
echo "$DASHBOARDS" | while read -r id revision name; do
  [ -n "$id" ] || continue
  file="$OUT/$name.json"
  if [ -s "$file" ] && grep -q "^$id $revision " "$OUT/versions.txt" 2>/dev/null; then
    grep "^$id $revision " "$OUT/versions.txt" >> "$OUT/versions.tmp"
    continue
  fi
  used=$revision
  if ! curl -fsSL --max-time 60 "$API/$id/revisions/$revision/download" -o "$file.download"; then
    latest=$(curl -fsSL --max-time 30 "$API/$id" | sed -n 's/.*"revision": *\([0-9][0-9]*\).*/\1/p' | head -n 1)
    if [ -z "$latest" ] || ! curl -fsSL --max-time 60 "$API/$id/revisions/$latest/download" -o "$file.download"; then
      echo "AVERTISSEMENT : tableau $id ($name) non téléchargé (grafana.com injoignable ?)" >&2
      rm -f "$file.download"
      [ -s "$file" ] && grep "^$id " "$OUT/versions.txt" >> "$OUT/versions.tmp" 2>/dev/null
      continue
    fi
    echo "Révision $revision du tableau $id introuvable : révision $latest prise à la place"
    used=$latest
  fi
  # Source de données : celle de Grafana, uid « prometheus » (provisioning/datasources/prometheus.yml)
  sed -E 's/\$\{[A-Za-z_]*([Pp]rometheus|PROMETHEUS)[A-Za-z_]*\}/prometheus/g' "$file.download" > "$file"
  rm -f "$file.download"
  chmod 644 "$file"
  echo "$id $revision $used $name" >> "$OUT/versions.tmp"
  echo "Tableau $id ($name) : révision $used"
done
mv "$OUT/versions.tmp" "$OUT/versions.txt"
exit 0
