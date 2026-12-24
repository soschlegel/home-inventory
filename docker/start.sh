#!/bin/sh
# Startskript des Images:
#   server   auf die Datenbank warten, Migrationen anwenden, App starten
#   worker   warten, bis die App migriert hat, Worker starten
#   backup   auf die Datenbank warten, Sicherungsdienst starten
#   <befehl> beliebiger Befehl (Fehlersuche)
# Schlägt etwas fehl, endet der Container mit einer Meldung: nie eine App auf halb migriertem Schema.
set -e

log() { echo "[start] $*"; }
fehler() {
  echo "[start] FEHLER: $*" >&2
  exit 1
}

aufgabe="${1:-server}"
case "$aufgabe" in
  server | worker | backup) echo "$aufgabe" >/tmp/aufgabe ;;
  *) exec "$@" ;;
esac

for name in PGHOST PGUSER PGPASSWORD PGDATABASE; do
  eval "[ -n \"\${$name:-}\" ]" || fehler "$name ist nicht gesetzt (docker-compose.yml, DB_PASSWORD im Stack)."
done
# Aus den Einzelangaben, damit im Passwort jedes Zeichen stehen darf.
DATABASE_URL="$(node -p 'const e = encodeURIComponent, p = process.env; `postgresql://${e(p.PGUSER)}:${e(p.PGPASSWORD)}@${p.PGHOST}:${p.PGPORT || 5432}/${e(p.PGDATABASE)}`')"
export DATABASE_URL

ende=$(($(date +%s) + 60))
until meldung="$(PGCONNECT_TIMEOUT=5 psql -Atqc 'SELECT 1' 2>&1)"; do
  case "$meldung" in
    *"password authentication failed"*)
      fehler "Die Datenbank lehnt DB_PASSWORD ab. Das Passwort gilt seit dem ersten Start; ein neuer Wert im Stack ändert es nicht (docs/betrieb.md, Häufige Fehler)." ;;
  esac
  [ "$(date +%s)" -lt "$ende" ] || fehler "Datenbank nach 60 s nicht erreichbar: $meldung"
  sleep 2
done

frage() { psql -Atqc "$1" 2>/dev/null; }
migrationen() { ls /opt/prisma/prisma/migrations | grep '^[0-9]'; }
erledigt() { [ "$(frage "SELECT 1 FROM _prisma_migrations WHERE migration_name = '$1' AND finished_at IS NOT NULL AND rolled_back_at IS NULL")" = 1 ]; }

# Vor neuen Migrationen den Dienst backup um eine Sicherung bitten: Er löscht die Datei, wenn sie gelungen ist. Nicht beim ersten Start
# (nichts da) und nicht nach einer gescheiterten Migration (sonst käme mit jedem Neustart eine Sicherung dazu).
sichere_vor_migration() {
  [ "$(frage "SELECT to_regclass('_prisma_migrations') IS NOT NULL")" = t ] || return 0
  [ "$(frage 'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL')" = 0 ] || return 0
  neu=""
  for name in $(migrationen); do erledigt "$name" || neu="$neu $name"; done
  [ -n "$neu" ] || return 0
  log "Neue Migrationen:$neu. Warte auf die Sicherung davor …"
  bitte="$DATA_DIR/.sicherung-bitte"
  touch "$bitte"
  ende=$(($(date +%s) + 540))
  while [ -e "$bitte" ]; do
    [ "$(date +%s)" -lt "$ende" ] || fehler "Keine Sicherung zustande gekommen, darum keine Migration und kein Start. Grund: Log des Containers backup."
    sleep 1
  done
}

case "$aufgabe" in
  server)
    sichere_vor_migration
    # Prisma sperrt die Datenbank dabei: Startet die App doppelt, migriert nur eine.
    log "Migrationen anwenden …"
    node /opt/prisma/node_modules/prisma/build/index.js migrate deploy --config /opt/prisma/prisma.config.mjs ||
      fehler "Migration fehlgeschlagen, die App startet nicht (Grund siehe oben; docs/betrieb.md, Häufige Fehler)."
    log "App starten."
    exec node /app/server.js
    ;;
  worker)
    letzte="$(migrationen | tail -n 1)"
    until erledigt "$letzte"; do
      [ -n "${gemeldet:-}" ] || log "Warte, bis die App die Datenbank vorbereitet hat …"
      gemeldet=ja
      sleep 3
    done
    exec node /app/worker.mjs
    ;;
  backup) exec node /app/sicherung.mjs dienst ;;
esac
