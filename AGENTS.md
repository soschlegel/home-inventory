# AGENTS.md – Hausinventar

Regeln für die Arbeit an diesem Projekt.

Entwurf, Datenmodell und Pakete: [docs/entwurf.md](docs/entwurf.md).

## Abweichungen von den übergreifenden Vorgaben

- **Drei Rollen** (Administrator, Bearbeiter, Betrachter), geprüft an einer Stelle (`src/server/access/regeln.ts`).
- **Anmeldung nur über Anbieter** (Google, wahlweise ein OpenID-Connect-Anbieter) und nur für zugelassene Adressen; kein Passwort, kein zweiter Faktor. Ohne Sitzung offen sind nur `/login`, `/api/auth/callback/google`, `/api/auth/callback/oidc` und `/api/health`.
- **Keine API-Keys, kein REST, kein MCP** bis Paket 3. Das AuditLog kennt darum nur die Kanäle `WEB` und `SYSTEM`.

## Befehle

| Zweck | Befehl |
|---|---|
| Entwicklungs-Datenbank | `docker compose -f docker-compose.dev.yml up -d` (Container `inventar-pg`, Port 5435) |
| Abhängigkeiten | `npm ci` |
| Schema anwenden | `npx prisma migrate dev` |
| Entwicklung | `npm run dev` (Port 3500, nur an `localhost`; anderer Port: `npm run dev -- --port 3510`) und `npm run worker` |
| Beispielhaushalt | `npm run beispieldaten` (nur gegen eine Datenbank auf `_dev`; wiederholbar, stellt seine eigenen Einträge auf den Ausgangsstand) |
| Prüfen | `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` – nacheinander, nie gleichzeitig (alle erzeugen denselben Prisma-Client) |
| Einzelner Test | `npx vitest run <pfad>` |
| Bausteine ansehen | `/components` (nur Entwicklung, ohne Menüpunkt) |

Pakete über die Skills unter `.claude/skills/`:

- Einrichten: `node .claude/skills/paket-einrichten/einrichten.mjs <paket>`
- Prüfen: `node .claude/skills/paket-pruefen/pruefen.mjs [--nur <pfad>]`
- Ansehen: `node .claude/skills/ansehen/ansehen.mjs / /locations [--dunkel] [--als betrachter]`
- Abschließen: `node .claude/skills/paket-abschliessen/abschliessen.mjs <paket> --trocken`

In Git Bash vor `ansehen` `MSYS_NO_PATHCONV=1` setzen, sonst wird aus `/locations` ein Windows-Pfad.

Die Skills stammen unverändert aus der Skills-Vorlage; hier nur `.claude/skills/projekt.json` ändern. Abgleich: `node <vorlage>/abgleich.mjs <repo>`.

## Projektregeln

**Aufbau**

- Sprache: Deutsch in Oberfläche, Doku und Commits. Bezeichner deutsch für Fachbegriffe, englisch für Technik. Texte der Oberfläche ohne „du“ und „Sie“.
- Fachlogik liegt in `src/server/dienste/`, Prisma-Aufrufe nur unter `src/server/`. Jede Dienstfunktion bekommt als erstes Argument einen `Akteur` und prüft ihn (`src/server/access/pruefen.ts`); schreibende tragen in derselben Transaktion ins AuditLog ein (`auditEintrag`).
- Server Actions rufen Dienste über `fuehreAus` (`src/server/aktion.ts`).
- `src/server/dienste/intern/` sind Helfer ohne Rechteprüfung, nur für Dienste. Jede neue Dienstfunktion braucht eine Zeile in der Tabelle von `rechte.db.test.ts`, sonst schlägt der Test fehl.
- `/api/internal/*` ist nur für die eigene Oberfläche (Sitzungs-Cookie): Abfragen beim Tippen, weil sich Server Actions nicht abbrechen lassen, und das Hochladen, weil sie keinen Fortschritt melden. Keine öffentliche Schnittstelle.
- **Jede Seite unter `(app)` ruft selbst `await akteurFuerSeite()` auf.** Das Layout allein schützt ihren Inhalt nicht. Ein Test prüft es.
- **Adressen sind englisch** (Pfade, Parameter, feste Werte), alles andere deutsch. Werte übersetzt `src/lib/adress-werte.ts`, Orte `ortParameter` (`src/lib/ort.ts`). Neuer Ordner unter `src/app`: in `src/app/adressen.test.ts` eintragen.
- Neue Seite: Breite in `src/components/rahmen/seitenbreite.ts`, Menüpunkt in `navigation.ts` erst zusammen mit der Seite.

**Anmeldung**

- Wer hinein darf, entscheidet nur `zulassungFuer` (`src/server/anmeldung/zulassung.ts`): `ADMIN_EMAILS`, dann die Tabelle `Freigabe`. Es läuft bei der Anmeldung und bei jeder Anfrage (`sitzungsStandFuerToken`). `User.rolle` gilt nur für Test-Personen; anderswo nie lesen.
- Auth.js macht nur den Weg zum Anbieter und zurück. Kein `auth()`, keine weiteren Auth.js-Routen: Den Akteur liefern `akteurFuerSeite` und `verlangeAkteur`.
- Der Adapter in `src/server/auth.ts` verwirft bei der Anmeldung die bisherige Sitzung. Ohne das verknüpft Auth.js das neue Konto mit der Person, die im Browser noch angemeldet ist.
- Verknüpft ist ein Konto über Anbieter und Nutzerkennung, beim eigenen Anbieter samt Aussteller (`oidc:<Aussteller>`). Je Person und Anbieter gibt es höchstens ein Konto.
- Adressen immer über `src/server/anmeldung/adresse.ts` lesen und vergleichen, nie mit `toLowerCase`.
- Rücksprungziele sind fremde Eingaben: nur über `sicheresZiel` (`src/lib/rueckweg.ts`).
- Ins Protokoll kommen weder Adressen noch Tokens; Fehler von Auth.js schreibt `src/server/anmeldung/protokoll.ts`.
- `src/server/anmeldung/wege.test.ts` findet Routen und Server Actions ohne Prüfung. Neue Server Actions laufen über `fuehreAus`.
- Tests der Anmeldung nutzen den Schein-Anbieter `src/server/test-schein-anbieter.ts`; er darf nie aus der App eingebunden werden.
- Die öffentliche Adresse steht in `AUTH_URL`, gelesen über `appAdresse()` (`src/lib/app-adresse.ts`).

**Daten**

- Migrationen sind rein ergänzend, eine je Paket. CHECK-Bedingungen, Indizes auf `lower(name)` und der Fremdschlüssel der Lagerorte stehen nur in den Migrationen, nicht im Prisma-Schema.
- Der Anfangsbestand hat feste, sprechende Ids (`standort-zuhause`, `einheit-stueck`, `art-schrank`). Ids darum nie als cuid prüfen, nur als nicht leeren Text.
- Ein Lagerort liegt immer im Raum seines Elternorts; wechselt ein Ort den Raum, zieht die Datenbank den Unterbaum nach (`ON UPDATE CASCADE`). Zyklen verhindert sie nicht, das ist Aufgabe des Dienstes.
- Sperren in fester Reihenfolge: zuerst `sperreOrte` (`aendern` beim Umhängen und Löschen, sonst `benutzen`), dann die Zeilen Einkauf, Gruppe, Gegenstand, Exemplar, Einkaufsposten (mehrere je Tabelle nach Id sortiert), zuletzt `sperreInhalt`. Andersherum drohen Verklemmungen.
- Ein Ort ist außerhalb der Datenbank ein Text: `raum:<id>`, `lagerort:<id>`, `person:<id>` oder leer (`src/lib/ort.ts`).
- Mengen sind Texte mit Punkt („2.5“) und höchstens drei Nachkommastellen; rechnen nur mit `src/lib/menge.ts` oder `Decimal`, nie mit `number`.
- Änderungen verlangen die gelesene `version`. Ausnahme ist `bucheMenge` (− und +): Dort zählt die Änderung, damit zwei gleichzeitige Entnahmen beide gelten.
- Fehlmengen werden berechnet, nie gespeichert. Ein `Einkaufsposten` hält nur Haken, Wunschmengen und Ergänzungen; je Gruppe bzw. Gegenstand gibt es höchstens einen offenen (Teilindex).
- Wer den Bestand ändert, ruft in derselben Transaktion `raeumeHaken` auf, sonst bleiben Haken an gedecktem Bedarf stehen.
- Die JIT-Übersetzung von PostgreSQL ist abgeschaltet (`src/server/db.ts`); sie kostete bei den Ortsabfragen über eine Sekunde.
- Geldbeträge als ganze Cent, Datumswerte ohne Uhrzeit als `@db.Date`.
- Tests mit Datenbank heißen `*.db.test.ts` und laufen nur gegen eine Datenbank auf `_test` (`DATABASE_URL_TEST`); ohne sie werden sie übersprungen.

**Dateien**

- Dateien liegen unter `DATA_DIR/files/<2 Zeichen>/<sha256>`, Vorschaubilder daneben unter `vorschau/`; Pfade baut nur `src/server/speicher.ts` aus einem geprüften Hash. Gleicher Inhalt liegt einmal auf der Platte.
- Anhänge entstehen nur über `legeAnhangAn` (`src/server/dienste/anhaenge.ts`); es nimmt einen Puffer und braucht kein HTTP. Der Typ zählt nach Inhalt, nie nach Endung. Bilder werden immer neu kodiert (`src/server/bilder.ts`): So verschwindet die GPS-Position. Nie ein Original daneben ablegen.
- Schreiben und Entfernen einer Datei laufen unter `sperreInhalt` (Sperre je Hash, nach allen anderen Sperren). Wer Anhänge löscht, auch per Kaskade, sammelt vorher ihre Hashes und ruft nach dem Commit `raeumeDateien` auf. Reste holt die tägliche Wartung.
- `sharp` nur in `src/server/bilder.ts` einbinden (außer Tests und Beispielbilder) und nie in den Worker; ein Test prüft es.
- `/api/internal/attachments` läuft an `src/proxy.ts` vorbei, weil Next.js den Körper sonst puffert und bei 10 MB abschneidet. Die Route prüft Herkunft, Sitzung und Schreibrecht selbst, bevor sie den Körper liest.
- Bilder nie über `next/image`: Dessen Zwischenspeicher prüft keine Sitzung.

**Oberfläche**

- Farben nur über die Variablen in `src/app/globals.css`; `src/app/kontrast.test.ts` rechnet den Kontrast nach. Symbole aus `src/lib/symbole.ts`, Farben für Orte und Gruppen aus `src/lib/farben.ts`, keine Emojis.
- Bis etwa fünf Felder im Popup (`FormularDialog`), Mittleres im Detailfeld (Muster im Kopf von `src/components/ui/detailfeld.tsx`), Größeres auf eigener Seite in `EingabeSchutz`.
- „Zurück“ bei offenen Eingaben und in der Großansicht fängt `src/lib/verlauf-waechter.ts` ab. Sein Listener muss vor dem Router angemeldet sein, deshalb in `src/instrumentation-client.ts`.
- Orte wählt überall `OrtWahl` (bzw. `OrtFeld`) innerhalb von `OrteAnbieter`; `OrtPfad` zeigt Pfade ungekürzt.
- Hochladen nur über `ladeHoch` (`src/lib/hochladen.ts`): Die Warteschlange überlebt den Seitenwechsel. Dateifelder halten ihr `input`-Ereignis an, sonst schlägt `EingabeSchutz` an.
- Artikelgruppen und Geschäfte wählt überall `GruppenWahl`/`GeschaefteWahl` (Baustein `SuchAuswahl`); kurze feste Listen bleiben beim nativen `<select>`.
- Änderungen an der Einkaufsliste laufen nur über `src/lib/einkauf-warteschlange.ts`, nie als Server Action: Sie müssen ohne Netz, nach dem Schließen und doppelt gesendet richtig bleiben. Kennungen vergibt `neueKennung()`, weil `crypto.randomUUID` ohne https fehlt.
- Listen mit Bild: `Vorschaubild`, aber nur wenn `mitBildern(eintraege)`; ohne ein einziges Foto bleibt die Spalte weg.
- Berührungsflächen am Handy mindestens 44 px. Ansehen bei 390, 1440 und 2560 px, hell und dunkel.

**Betrieb**

- Ein Image für App, Worker und Sicherung; die Aufgabe wählt `docker/start.sh`. Neue Umgebungsvariable: `docker-compose.yml`, `stack.env.example` und `docs/betrieb.md` oder README ergänzen (`src/betrieb.test.ts` prüft es).
- Ein Push auf `main` lädt nach grünen Prüfungen das Image `latest` hoch, und Watchtower rollt es ohne weiteres Zutun aus. Neue Images müssen deshalb mit der bisherigen `docker-compose.yml` laufen. Geht das nicht, nennt der CHANGELOG „Stack neu ausrollen“.
- Der Worker bekommt keine Anmeldeangaben. Compose verweist auf keine Dateien aus dem Repository.
- Die App bittet vor neuen Migrationen um eine Sicherung (`/daten/.sicherung-bitte`) und startet nicht ohne sie.
- Hauptversionen von Node und PostgreSQL von Hand: `Dockerfile` (`postgresql17-client`), Compose und Workflow zusammen.
- Lokal ausprobieren: `docker build -t inventar-lokal .`, dann `IMAGE=inventar-lokal IMAGE_PULL=never` und ein eigener Projektname.

**Sonstiges**

- Neue `overrides` in `package.json` im `CHANGELOG.md` begründen und bei Updates prüfen, ob sie entfallen können.
- Version in `package.json` und Eintrag in `CHANGELOG.md` je Paket.
- Kein Zugriff auf laufende Installationen.
