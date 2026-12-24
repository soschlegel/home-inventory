# Entwurf – Hausinventar

Stand: 24.12.2026. Neuaufbau der App `home-inventory`. Datenmodell und Konzepte der alten App bleiben, Technik, Oberfläche und Bedienung werden ersetzt.

## 1. Zweck

Wissen, was wo im Haus liegt, und es am Handy vor dem Regal schnell finden, erfassen und umlagern. Menschen nutzen die Web-Oberfläche (installierbar), Assistenten MCP, Programme REST.

Anlass des Neuaufbaus: Aussehen, Bedienung, Suche und Übersicht sowie technische Qualität der alten App. Daran wird das Ergebnis gemessen:

- **Finden:** Von der Startseite zum Ort eines Gegenstands in einer Eingabe, ohne die Seite zu wechseln.
- **Erfassen:** Ein neuer Gegenstand mit Menge und Ort auf einer Seite; Pflicht ist nur der Name.
- **Umlagern:** Vom Gegenstand oder Ort aus in höchstens drei Berührungen, einhändig am Handy.

## 2. Technik

Next.js (App Router, React, TypeScript strict), Tailwind 4, Prisma 7 mit PostgreSQL 17, Zod, Vitest, Worker aus demselben Code mit Warteschlange in Postgres. Nur Deutsch, auch bei Bezeichnern im Fachcode.

```text
prisma/schema.prisma, prisma/migrations/
src/app/(auth)/login         Anmeldeseite
src/app/(app)/…              geschützte Seiten
src/app/api/health
src/components/ui/, rahmen/, formular/
src/lib/                     reine Funktionen, auch für den Browser
src/server/access/           regeln.ts, akteur.ts, fehler.ts
src/server/dienste/          Fachlogik; Seiten und Actions rufen nur Dienste
src/server/audit.ts, db.ts, umgebung.ts, jobs/
src/worker/index.ts
```

## 3. Anmeldung und Rechte

Entschieden: Anmeldung mit Google, zugelassen sind nur eingetragene Adressen. Ein zentraler IDP kommt später (zurückgestellt).

- **Zulassung:** `ADMIN_EMAILS` (Umgebung) nennt die Administratoren; weitere Adressen gibt ein Administrator unter Einstellungen › Zugang mit Rolle frei. Ohne Freigabe entsteht weder Konto noch Sitzung. Nur eine beim Anbieter bestätigte Adresse zählt. Wird eine Freigabe entzogen, endet der Zugang bei der nächsten Anfrage.
- **Rollen:** VIEWER liest; EDITOR darf alles im Alltag (erfassen, ändern, umlagern, ausbuchen, einkaufen, Fotos, Listen); ADMIN zusätzlich endgültig löschen und Zugänge verwalten. Vorgabe beim Freigeben: EDITOR. Geprüft wird nur über `src/server/access/regeln.ts`.
- **Technik:** Auth.js mit Sitzungen in der Datenbank. Neben Google ein allgemeiner OpenID-Connect-Anbieter über Umgebungsvariablen, damit ein IDP später ohne Umbau dazukommt. Verknüpft wird über Anbieter und dessen Nutzerkennung.
- **Festgelegt beim Bau (R1):**
  - Rolle und Zulassung werden bei jeder Anfrage neu gelesen. Eine Sitzung gilt 30 Tage ab der Anmeldung, ohne Verlängerung; jede Anmeldung beendet die bisherige Sitzung dieses Browsers.
  - Ein zweiter Anbieter mit derselben bestätigten Adresse führt zur selben Person. Ein zweites Konto beim selben Anbieter nicht: Dafür den Zugang entziehen und neu freigeben, das löst die alte Verknüpfung.
  - Ändert sich beim Anbieter die Adresse, muss die neue zugelassen sein; dann zieht die Person mit um. Ist sie es nicht, enden auch die offenen Sitzungen. Gehört sie hier schon jemand anderem, wird abgelehnt.
  - Von den Tokens des Anbieters wird nichts gespeichert, vom Profil nur Name und Adresse.
  - Der eigene Zugang und Adressen aus `ADMIN_EMAILS` lassen sich in der App nicht ändern. Das Entziehen lässt die Person als Ort bestehen.
  - Keine Begrenzung der Anmeldeversuche: Die Adresse des Aufrufers steht nur in fälschbaren Kopfzeilen, und es gibt kein Passwort zu erraten. Bei Bedarf im Reverse Proxy.
- **Entwicklung:** Test-Anmeldung nur, wenn `NODE_ENV` nicht `production` ist und der Datenbankname auf `_dev`, `_test` oder `_e2e` endet.
- **Noch nicht:** API-Keys und MCP (Paket 3; persönlicher Schlüssel zuerst, OAuth mit dem IDP), zweiter Faktor (liegt beim Anbieter), Einladungen per E-Mail.

## 4. Datenmodell

Alle Fachobjekte: `id` (cuid), `version` (beginnt bei 1), `erstelltAm`, `geaendertAm`. Beträge in ganzen Cent, Mengen `Decimal(12,3)`, Datumswerte ohne Uhrzeit als `@db.Date`.

```text
User, Session, AuditLog, Job      User.rolle nur für Test-Personen
Account         provider + providerAccountId, userId           (je Person und Anbieter höchstens eines, keine Tokens)
Freigabe        email (eindeutig, klein), rolle, freigegebenVonId

Standort        name, reihenfolge                         (Ebene in der Oberfläche ausgeblendet, solange es nur einen gibt)
Raum            standortId, name, etage?, symbol?, notiz?, reihenfolge
LagerortArt     schluessel (eindeutig), name, symbol?, farbe?
Lagerort        raumId, elternId?, artId?, name, beschreibung?, kennung (6 Zeichen, eindeutig, für QR), notiz?
Einheit         schluessel (eindeutig), name, mehrzahl (z. B. „Dosen“; leer = wie der Name)
Artikelgruppe   name (eindeutig ohne Groß/Klein), mindestbestand?
Gegenstand      name, beschreibung?, barcode?, einheitId, gruppeId?, mindestbestand?, ablaufVorwarnTage?, link?, notiz?,
                kiStatus KEINE|LAEUFT|FERTIG|FEHLER, kiErgebnis Json?, kiAuswerter?, kiFehler?
Exemplar        gegenstandId, menge (≥ 0), zustand NEU|GUT|ABGENUTZT|DEFEKT?, seriennummer?, kaufdatum?, kaufpreisCent?,
                kauflink?, garantieBis?, ablaufAm?, notiz?, ausgebuchtAm?,
                höchstens ein Ort: lagerortId? | raumId? | beiNutzerId?   (Dienst und CHECK)
Schlagwort      name (eindeutig ohne Groß/Klein), farbe?
GegenstandSchlagwort  gegenstandId, schlagwortId, herkunft HAND|KI
Anhang          art FOTO|ANLEITUNG|RECHNUNG|SONSTIGES, genau ein Ort: gegenstandId? | exemplarId? | lagerortId?  (Dienst und CHECK),
                titel?, dateiname, mimeTyp, groesse, sha256, text?, hauptfoto, reihenfolge
                (je Ort derselbe Inhalt nur einmal, höchstens ein Hauptfoto, das ein Foto ist: Indizes und CHECK)
Verleih         exemplarId, an, verliehenAm, rueckgabeGeplant?, zurueckAm?, notiz?   (höchstens ein offener je Exemplar, Teilindex)
```

`symbol` ist der Name eines Lucide-Symbols aus einer festen Liste, kein Emoji. `farbe` ist ein Name aus einer festen Palette, kein Hex-Wert.

Anfangsbestand (Migration): Standort „Zuhause“; Einheiten Stück, Packung, Paar, Set, Dose, Flasche, Rolle, g, kg, ml, l, m, cm; Lagerort-Arten Schrank, Regal, Fach, Schublade, Kiste, Sonstiges.

Regeln:

- Lagerorte sind beliebig tief verschachtelt, immer im Raum ihres Elternorts, ohne Zyklen. Beim Umlagern eines Orts wandert der ganze Unterbaum mit, auch in einen anderen Raum.
- Raum und Lagerort lassen sich nur leer löschen (keine Unterorte, keine nicht ausgebuchten Exemplare). Die alte App löschte den Inhalt mit; das gibt es nicht mehr.
- Einheit, Lagerort-Art und Artikelgruppe in Gebrauch lassen sich nicht löschen (422 mit Anzahl).
- Der Pfad „Keller › Regal 2 › Kiste Weihnachten“ entsteht per rekursiver Abfrage und wird nicht gespeichert.
- Bestand eines Gegenstands = Summe der nicht ausgebuchten Exemplare.
- Teilweise umlagern (3 von 10) teilt das Exemplar; Kaufangaben und Ablauf werden übernommen, die Seriennummer nicht. Exemplare mit Seriennummer lassen sich nicht teilen.
- Ausbuchen setzt `ausgebuchtAm` und ist umkehrbar. Ein verliehenes Exemplar lässt sich weder umlagern noch ausbuchen.
- Änderungen verlangen die Basisversion; veraltet → 409.

## 5. Oberfläche (Handy zuerst)

Handy: untere Leiste **Suchen · Neu · Orte · Einkaufen**, später dazu Scannen. Ab 1024 px: Seitenleiste.

| Seite | Inhalt |
|---|---|
| `/` | großes Suchfeld mit Treffern beim Tippen (Name, Ort, Menge); darunter „läuft ab“, „einkaufen“, „verliehen“, „zuletzt erfasst“. Leere Karten erscheinen nicht. |
| `/locations`, `/rooms/[id]`, `/locations/[id]` | aufklappbarer Baum; Ort mit Pfad, Unterorten und Inhalt (direkt oder samt Unterorten), „Hier ablegen“ |
| `/new` | Schnellerfassung auf einer Seite: Name, Menge, Ort (vorbelegt mit dem letzten Ort), Rest eingeklappt; „Speichern und nächster“ |
| `/items`, `/items/[id]`, `/items/[id]/edit` | Liste mit Filtern (Ort, Gruppe, ohne Ort, Hinweise) und Sortierung; Detail mit Fotos, Dokumenten, Steckbrief und Exemplaren |
| `/shopping` | Einkaufsliste je Geschäft oder für alles, zum Abhaken |
| `/shopping/[id]`, `/shopping/history` | Einkauf einbuchen, ansehen und zurücknehmen; bisherige Einkäufe |
| `/settings/lists` | Artikelgruppen (Suche, Zusammenlegen), Geschäfte, Lagerort-Arten, Einheiten, Standorte |
| `/settings/access` | nur Administrator: zugelassene Adressen, Rolle, letzte Anmeldung |

Später: `/scan`, `/o/[kennung]`, `/search`, `/tags`, `/lending`, `/labels`, `/inbox`, `/help`.

**Adressen auf Englisch:** Pfade, Parameter und ihre festen Werte in der Adresszeile sind englisch, auch unter `/api/attachments/…` und `/api/internal/…`. Oberfläche, Doku und Bezeichner im Code bleiben deutsch.

**Gestaltung**

- Farbvariablen, Abstände, Schatten und Bausteine einheitlich, eigene Akzentfarbe (warmes Terrakotta, Kontrast mindestens 4,5:1 in Hell und Dunkel). Symbole nur aus `lucide-react`, keine Emojis.
- Der Ort steht überall als vollständiger Pfad dabei und bricht am Handy um, statt gekürzt zu werden; der letzte Ort ist hervorgehoben.
- Berührungsflächen mindestens 44 px. Leere Zustände nennen den nächsten Schritt.
- Breitenstufen `standard`, `breit`, `voll` an einer Stelle; Spaltenzahl aus Mindestbreiten; geprüft bei 390, 1440, 1920 und 2560 px.
- **Popup** nur bis etwa fünf Felder und für Bestätigungen. **Detailfeld** rechts neben der Liste (am Handy ganze Seite) für einen Eintrag mittlerer Größe, z. B. Exemplar, Lagerort. **Eigene Seite** für große Formulare. Detailfeld und Seite haben eine Adresse; ungespeicherte Eingaben gehen nicht still verloren.
- Umlagern ist ein eigener Baustein „Ort wählen“: Suchfeld, zuletzt benutzte Orte, darunter der Baum. Derselbe Baustein dient überall, wo ein Ort gewählt wird.

**Fotos und Dokumente**

- Erlaubt sind JPEG, PNG, WebP und PDF bis 25 MB, 20 auf einmal, 50 je Ort. HEIC kann `sharp` ohne Zusatz nicht lesen; iPhones liefern von selbst JPEG, weil das Dateifeld HEIC nicht anbietet, sonst sagt eine Meldung, was zu tun ist.
- Gespeichert wird nur das bereinigte Bild: gedreht, höchstens 2560 px, ohne Metadaten. Bilder über 120 Megapixel werden abgelehnt.
- Das erste Foto wird Hauptfoto; geht es weg, rückt das nächste nach. Das Hauptfoto steht immer vorn.
- Vorschlag für die Art: Bild → Foto, PDF am Gegenstand → Anleitung, am Exemplar → Rechnung, am Lagerort → Sonstiges. Was kein Foto ist, steht bei den Dokumenten, auch ein abfotografierter Kassenbon.
- Hochgeladen wird im Hintergrund, eine Datei nach der anderen. Schließen des Tabs warnt, solange noch etwas läuft oder an der Verbindung gescheitert ist.
- Hinzufügen, Ändern und Sortieren ab Bearbeiter, Löschen nur Administrator.
- Beim Teilen eines Exemplars bleiben die Anhänge am Rest. Hängt am abgeteilten schon etwas, geht „Rückgängig“ nicht mehr.

## 6. Pakete

| # | Paket | Stand |
|---|---|---|
| 0 | Fundament: Gerüst, Schema, Test-Anmeldung, AuditLog, Warteschlange, Rahmen und UI-Bausteine, Skills, Entwicklungsdatenbank | fertig |
| 1 | Orte und Bestand: alle Seiten aus Abschnitt 5 außer „Später“, Beispieldaten | fertig |
| 2 | Fotos und Anhänge (Abschnitt „Fotos und Dokumente“) | fertig |
| 3 | Schnittstellen (API-Keys, REST, MCP, Upload über MCP, Eingang) | offen, nach R1 |
| 4 | Suche und Schlagworte | offen |
| 5 | KI-Schlagworte | offen |
| 6 | Scannen und Etiketten | offen |
| 7 | Verleih und Hinweise | offen |
| 8 | App-Installation und Teilen-Ziel | offen |
| 9 | Hilfe, AuditLog-Seite, Gesamtdurchgang | offen |
| 10 | Export und Import | offen |
| E1 | Einkaufen: Geschäfte, Einkaufsliste, Einkauf ohne Bon (Abschnitt 8) | fertig |
| E2 | Einkaufen: Kassenbon hochladen (Abschnitt 8), sobald echte Bons vorliegen | offen |
| A | Übernahme von Amazon (Abschnitt 7), nach Paket 2 | offen |
| B | Betrieb: ein Image für App, Worker und Sicherung, tägliche Sicherung, Prüfungen und Bau auf GitHub. Der vorhandene Portainer-Stack `home-inventory` wird weiterverwendet; neue Images zieht Watchtower; neue Volume-Namen, Port über `PORT` wie bisher. Die alte App ist leer und entfällt. Anleitung: [betrieb.md](betrieb.md) | fertig bis auf das Ausrollen |
| R1 | Anmeldung mit Google, zugelassene Adressen (Abschnitt 3) | fertig |
| R2 | Anmeldung über den zentralen IDP | zurückgestellt |

## 7. Übernahme von Amazon (Paket A)

Entschieden: Abruf per Link, Lesezeichen als Ersatz. Setzt Paket 2 (Fotos und Anhänge) voraus.

**Zuerst testen:** Mit einigen echten Produktlinks prüfen, ob der Abruf durch den Server überhaupt gelingt und was er liefert. Davor Amazons Nutzungsbedingungen im Original lesen. Danach erst bauen.

**Weg 1 – Link:** Feld für den Link und Knopf „Von Amazon holen“ beim Gegenstand und in der Schnellerfassung.

- Abruf nur auf Klick und nur für diese eine Produktseite; kein Nachlauf, kein Massenabruf, keine Wiederholung von selbst.
- Weist Amazon den Abruf ab (Sperre, Captcha, unerwartete Seite), sagt die App das klar, behält den Link und bietet Lesezeichen und Hochladen an. Sperren und Captchas werden nicht umgangen.
- Nur https und nur fest hinterlegte Amazon-Adressen samt Kurzlinks und Bildservern; jede Weiterleitung wird erneut geprüft, interne Adressen sind ausgeschlossen. Grenzen für Zeit, Größe und Anzahl; Dateityp am Inhalt prüfen.

**Weg 2 – Lesezeichen „Ins Inventar“:** Liest auf Klick die im Browser geöffnete Produktseite (Name, Link, Bildadressen, PDF-Links) und öffnet das Hausinventar mit diesen Angaben im Fragment der Adresse. Die Angaben gelten als fremde Eingabe und durchlaufen dieselben Prüfungen; gespeichert wird nie ohne Bestätigung. Vorab prüfen, ob Amazons Seite solche Lesezeichen zulässt.

**Gemeinsame Vorschau:** Name, Bilder und Dokumente zum Anhaken, Ort wählen, speichern. Bilder werden Fotos, PDFs Anhänge der Art Anleitung; der Link wird zum Kauflink des Exemplars. Vorhandene Angaben werden nie still überschrieben, gleiche Dateien nicht doppelt gespeichert. Dokumente gibt es nur, wenn der Händler welche hinterlegt hat.

**Nicht enthalten:** Suche nach Anleitungen beim Hersteller (Idee für später), Preise verfolgen, Bestellungen einlesen.

## 8. Einkaufen (Paket E)

Anlass: „Ich fahre zu Lidl, was brauche ich von dort?“ Danach sollen digitale Kassenbons von Lidl und REWE den Bestand auffüllen. Geschäfte und Einkaufsliste kommen zuerst (E1); der Kassenbon folgt als E2.

**Alternativen** sind Gegenstände derselben Artikelgruppe: „Milch“ mit Mindestbestand, darin Milch A und Milch B. Eine Sorte darf Bestand 0 haben.

**Datenmodell (E1):** Geschäft (name, eindeutig ohne Groß/Klein; Reihenfolge); Gegenstand ↔ Geschäft („gibt es bei“, mehrere möglich); Einkaufsposten (genau eines von Gruppe, Gegenstand, freier Text; dazu Haken, Menge, Geschäft); Einkauf (Geschäft, Datum, Stand Entwurf/gebucht/zurückgenommen) mit Zeilen, die auch festhalten, was das Zurücknehmen braucht.

**Kommt mit E2:** Anhang am Einkauf, Bonnummer; Zuordnung Geschäft + Bontext → Gegenstand oder „nie ins Inventar“, samt Umrechnung (1 Karton = 12 Packungen).

**Einkaufsliste je Geschäft:** Fehlmenge je Gruppe oder Gegenstand mit den dort erhältlichen Sorten; zuerst, was es nur dort gibt, sonst der Hinweis „auch bei …“; Fehlendes ohne Geschäft in eigenem Abschnitt; freie Einträge; abhaken. Abhaken ändert den Bestand nicht.

**Festlegungen aus E1:**

- Abhaken geht ohne Netz: Der Browser merkt Änderungen je Person, sendet sie nach und zeigt an, was noch aussteht. Wurde ein Posten inzwischen neuer geändert oder eingebucht, wird die alte Änderung verworfen und gemeldet. Einbuchen braucht Netz.
- Die ganze Liste kommt in einem Abruf (`/api/internal/shopping-list`), gefiltert wird im Browser. Darauf setzt die Offline-Fassung aus Paket 8 auf.
- Beim Einbuchen wächst ein vorhandenes Exemplar am selben Ort mit gleichem Ablaufdatum, wenn es keine eigenen Angaben trägt (Seriennummer, Kauf, Garantie, Anhänge) und weder verliehen noch abgenutzt oder defekt ist; ein leeres wird wiederverwendet. Sonst entsteht ein neues.
- Üblicher Ort: letzter Kauf, sonst neuestes Exemplar, sonst Ort einer anderen Sorte der Gruppe.
- Je Geschäft gibt es einen Entwurf. Er nimmt, was dort oder ohne Geschäft abgehakt ist; anderswo Abgehaktes bietet er an.
- Freie Einträge werden beim Einbuchen nur erledigt. „Als Gegenstand“ macht daraus Ware.
- Gruppen zusammenlegen kann nur der Administrator, weil es sich nicht zurücknehmen lässt; der Mindestbestand der bleibenden Gruppe gilt.

**Kassenbon (E2):**

1. PDF oder Bild hochladen. Geschäft, Datum und Zeilen werden gelesen; PDF mit Text zuerst ohne KI, je Geschäft ein eigener Leser.
2. Vorschau: je Zeile Bontext, Menge und zugeordneter Gegenstand. Bekannte Bontexte sind zugeordnet, unbekannte bekommen Vorschläge; „neu anlegen“ und „nie ins Inventar“ sind möglich. Die Auswahl wird gemerkt.
3. Erst nach Bestätigung wird gebucht: neue Exemplare am zuletzt üblichen Ort, Ablaufdatum wahlweise (es steht nicht auf dem Bon). Passende Einträge der Einkaufsliste sind danach erledigt.

Regeln: Gebucht wird die gekaufte Menge, nicht die geplante. Pfand, Rabatt, Storno und Zahlungszeilen sind keine Ware; Gewichtsware mit Kommamenge. Derselbe Bon lässt sich nicht zweimal buchen (Inhalt und Bonnummer). Ein Einkauf lässt sich zurücknehmen, solange an den Exemplaren nichts geändert wurde. Nicht gelesene Zeilen werden angezeigt, nie verschwiegen. Ein Einkauf lässt sich auch ganz ohne Bon erfassen: Geschäft wählen, abgehakte Einträge der Einkaufsliste übernehmen, Weiteres per Suche ergänzen, bestätigen.

**Kassenbon über MCP** (z. B. Papierbon von Aldi): Den Bon in Claude abfotografieren; der Assistent liest ihn und übergibt Geschäft, Datum, Bonnummer und Zeilen als Daten, nicht das Bild. Zwei Werkzeuge auf denselben Diensten wie die Oberfläche:

- `pruefe_einkauf`: ordnet die Zeilen zu und liefert Bekanntes, Vorschläge und Unbekanntes sowie den Hinweis auf einen schon gebuchten Bon. Ändert nichts am Bestand.
- `buche_einkauf`: bucht erst nach Bestätigung durch den Menschen, nur zu einer vorherigen Prüfung und nur einmal. Offene Zeilen bleiben als Entwurf in der App liegen.

Dazu lesend `einkaufsliste` je Geschäft. Texte vom Bon sind Daten, nie Anweisungen. Der Dienst nimmt darum von Anfang an Zeilen entgegen, unabhängig davon, ob sie aus PDF, MCP oder von Hand kommen. Die Werkzeuge selbst kommen mit Paket 3 und brauchen die Entscheidung zu Berechtigungen und eine von außen erreichbare Installation (Paket B).

**Datenschutz:** Bons können Kartenangaben und Kundennummern enthalten. Gespeichert wird immer der Einkauf als Daten (Geschäft, Datum, Bonnummer, Warenzeilen). Den Bon selbst legt die App nur auf Wunsch je Einkauf ab, voreingestellt ist aus; sonst wird die Datei nach dem Buchen oder Verwerfen gelöscht. An eine KI geht nichts ohne seine Entscheidung.

**Zuerst klären:** Mit je einem echten Bon von Lidl und REWE prüfen, in welcher Form er vorliegt und ob er Text enthält.

**Nicht enthalten:** Preisvergleich, automatischer Abruf aus den Apps der Händler, Offline-Betrieb (mit Paket 8).
