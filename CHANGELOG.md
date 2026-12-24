# Änderungsprotokoll

Alle nennenswerten Änderungen, neueste zuerst.

## 2.5.0 – 24.12.2026

Betrieb: Image, Sicherung und selbsttätige Aktualisierung über Watchtower. Anleitung: [docs/betrieb.md](docs/betrieb.md).

### Neu

- **Ein Image** für App, Worker und Sicherung (`soschlegel/home-inventory`). Migrationen laufen beim Start; scheitert eine, startet die App nicht und nennt den Grund.
- **`docker-compose.yml`** für Portainer mit eigenen Volumes; die der alten App bleiben unberührt.
- **Tägliche Sicherung** von Datenbank und Dateien, zusätzlich vor jeder neuen Migration, und Wiederherstellen mit einem Befehl.
- **GitHub Actions** prüfen jeden Stand, bauen auf `main` das Image und laden es zu Docker Hub hoch; Watchtower auf dem Server zieht es.

### Geändert

- **Adressen sind englisch**, z. B. `/items`, `/locations`, `/shopping`. Alte Lesezeichen gelten nicht mehr, Weiterleitungen gibt es nicht.
- Der Worker verlangt keine Anmeldeangaben mehr.

### Behoben

- Erfassen mit unpassenden Formulardaten ergab einen Serverfehler, weil vor der Rechteprüfung gelesen wurde.

### Abhängigkeiten

- `esbuild` (nur Entwicklung) packt den Worker in eine Datei.

## 2.4.0 – 24.12.2026

Anmeldung mit Google: Die App lässt sich damit auch außerhalb der Entwicklung benutzen.

### Neu

- **Anmelden mit Google** und wahlweise einem eigenen OpenID-Connect-Anbieter, danach zurück zur aufgerufenen Seite.
- **Einstellungen › Zugang** (Administrator): Adressen mit Rolle freigeben, Rolle ändern, Zugang entziehen. Beides gilt ab der nächsten Anfrage.
- Ohne Zulassung entstehen weder Person noch Sitzung.

### Betrieb

- `APP_URL` heißt jetzt `AUTH_URL`; der alte Name gilt nur noch in der Entwicklung.
- Neu und im Betrieb Pflicht: `AUTH_SECRET`, `ADMIN_EMAILS` und ein vollständiger Anbieter. Sonst startet die App nicht und nennt, was fehlt. Anleitung in der README.

### Abhängigkeiten

- `next-auth` (Auth.js 5) und `@auth/prisma-adapter`.

## 2.3.0 – 24.12.2026

Einkaufen: „Ich fahre zu Lidl, was brauche ich von dort?“

### Neu

- **Einkaufsliste** unter „Einkaufen“, je Geschäft oder für alles: was unter dem Mindestbestand liegt, dazu von Hand Gesetztes und freie Einträge. Zuerst, was es nur dort gibt, dann „auch bei …“; was kein Geschäft hat, lässt sich gleich zuordnen.
- **Abhaken bei schlechtem Empfang:** Haken, Mengen und freie Einträge erscheinen sofort, bleiben auch nach Neuladen oder Schließen im Browser gespeichert und werden nachgesendet, sobald wieder Netz da ist. Ein älterer Stand überschreibt dabei keinen neueren.
- **Einkauf einbuchen** ohne Bon: Abgehaktes übernehmen, Weiteres ergänzen, neue Ware anlegen. Der Ort ist vorbelegt; der Entwurf bleibt liegen, bis er gebucht ist. Ein gebuchter Einkauf lässt sich zurücknehmen, solange der Bestand daraus unverändert ist.
- **Geschäfte** pflegen unter Einstellungen › Listen; „Gibt es bei“ am Gegenstand, im Formular und beim Erfassen.
- **Auswahl mit Suche** für Artikelgruppen und Geschäfte: suchen, zuletzt Benutztes, Vorschlag aus dem Namen, gleich neu anlegen.
- **Artikelgruppen** durchsuchen, unbenutzte finden, zwei zusammenlegen (nur Administrator).

### Geändert

- „Nachkaufen“ ist in „Einkaufen“ aufgegangen; `/nachkaufen` leitet dorthin weiter.
- Beispielhaushalt: Geschäfte, Milch A und Milch B, Nudeln, ein gebuchter Einkauf. Die Gruppen „Werkzeug“ und „Leuchtmittel“ entfallen, weil sich ihre Gegenstände nicht gegenseitig ersetzen.

## 2.2.0 – 24.12.2026

Fotos und Dokumente: Dinge am Bild erkennen, Anleitung und Rechnung griffbereit.

### Neu

- **Fotos und Dokumente** an Gegenständen, Exemplaren und Lagerorten: JPEG, PNG, WebP und PDF bis 25 MB. Am Handy aufnehmen oder aus der Mediathek, am Rechner auswählen, ziehen oder einfügen; mehrere auf einmal, jede Datei mit eigenem Fortschritt und „Erneut versuchen“.
- **Schnellerfassung mit Foto.** Hochgeladen wird im Hintergrund, der nächste Gegenstand kann sofort folgen.
- **Großansicht** mit Blättern, Wischen und Zoom; Hauptfoto wählen, Reihenfolge, Titel und Art ändern, löschen.
- **Vorschaubilder** in Gegenstandsliste, Suchtreffern, „Zuletzt erfasst“ und im Inhalt eines Orts.
- **Metadaten entfernt:** Aus jedem Bild verschwinden beim Hochladen alle Metadaten, auch die GPS-Position.
- Die Rückfrage beim Löschen nennt, wie viele Anhänge mitgehen. Nicht mehr gebrauchte Dateien räumt die App selbst auf.

### Betrieb

- Neue Einstellung `DATA_DIR` für den Ordner mit den Dateien; außerhalb der Entwicklung Pflicht.

### Abhängigkeiten

- `sharp` für Prüfen, Drehen und Verkleinern von Bildern.

## 2.1.0 – 24.12.2026

Orte und Bestand: Die App ist im Alltag benutzbar.

### Neu

- **Suche** auf der Startseite mit Treffern beim Tippen, samt Ort und Menge; Taste `/` und „Suchen“ in der unteren Leiste setzen den Fokus. Darunter: Läuft ab, Nachkaufen, Verliehen, Zuletzt erfasst.
- **Orte** als Baum aus Räumen und beliebig verschachtelten Lagerorten: anlegen, ändern, umhängen, löschen (nur leer).
- **Erfassen** auf einer Seite; „Speichern und nächster“ behält den Ort. Ähnliche vorhandene Gegenstände werden angeboten.
- **Umlagern** ganz oder in Teilen mit „Rückgängig“, Menge mit − und + ändern, ausbuchen und zurückholen.
- **Gegenstandsliste** mit Filtern und Sortierung in der Adresse, **Nachkaufen** nach Mindestbestand je Gegenstand oder Artikelgruppe.
- **Listen** für Artikelgruppen, Lagerort-Arten, Einheiten (neu mit Mehrzahl) und Standorte.
- **Beispielhaushalt** für die Entwicklung: `npm run beispieldaten`.

## 2.0.0 – 24.12.2026

Neuaufbau. Die bisherige App (1.x) ist entfernt; ihre Daten werden nicht übernommen.

### Neu

- **Gerüst** mit Next.js, Prisma und PostgreSQL, Hintergrund-Worker mit Warteschlange, AuditLog.
- **Datenbankschema** für Orte, Gegenstände, Exemplare, Anhänge und Verleih samt Anfangsbestand (Einheiten, Lagerort-Arten).
- **Rahmen** mit Seitenleiste am Rechner und unterer Leiste am Handy, hell und dunkel.
- **Bausteine**: Detailfeld neben der Liste, Popup, Formulare mit Schutz ungespeicherter Eingaben, Tabelle, Symbol- und Farbauswahl. Übersicht in der Entwicklung unter `/bausteine`.
- **Test-Anmeldung** für die Entwicklung. In `production` ist die App geschlossen, bis die Anmeldung entschieden ist.

### Abhängigkeiten

- `overrides` für `effect` und `mysql2`: Prisma bringt Fassungen mit bekannten Sicherheitslücken mit (GHSA-7589-6fvf-x4pw, GHSA-f763-mv98-7rv9). Beim nächsten Prisma-Update prüfen, ob sie entfallen können.
