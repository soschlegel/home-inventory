#!/bin/sh
# Zustand des Containers je nach Aufgabe, die start.sh vermerkt hat.
case "$(cat /tmp/aufgabe 2>/dev/null)" in
  server) exec wget -qO /dev/null "http://127.0.0.1:${PORT:-3000}/api/health" ;;
  # Der Worker frischt die Datei bei jedem gelungenen Durchgang auf.
  worker) [ -n "$(find /tmp/worker-bereit -mmin -10 2>/dev/null)" ] ;;
  # Steht nur, solange die letzte Sicherung gelungen ist.
  backup) [ -f /tmp/sicherung-gesund ] ;;
  *) exit 1 ;;
esac
