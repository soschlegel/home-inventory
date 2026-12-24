# Betrieb in Portainer

`https://inventar.example.de` steht überall für die eigene Adresse der App.

Der vorhandene Stack `home-inventory` wird weiterverwendet. Neue Versionen zieht Watchtower, das schon auf dem Server läuft.

Mit * markierte Bezeichnungen sind nicht in der Portainer-Dokumentation nachgesehen und können anders heißen.

## 1. Vorbereiten

1. **GitOps updates** beim Stack `home-inventory` müssen aus sein, sonst zieht Portainer die neue Compose-Datei, bevor die Variablen ausgefüllt sind. Der alte Stack darf bis zum Umstellen weiterlaufen: Das neue Image heißt anders, Watchtower tauscht die alten Container also nicht aus.
2. **Google-Zugang anlegen:** [README, „Anmeldung einrichten“](../README.md#anmeldung-einrichten), Schritt 1. Weiterleitungs-URI: `https://inventar.example.de/api/auth/callback/google`.
   *Prüfen:* Client-ID und Clientschlüssel sind notiert.
3. **GitHub** › Settings › Secrets and variables › Actions: `DOCKERHUB_USERNAME` und `DOCKERHUB_TOKEN` sind da. Das Token braucht Lese- und Schreibrecht. `PORTAINER_WEBHOOK_URL` wird nicht mehr gebraucht.
4. **Neubau nach `main` bringen** und unter GitHub › Actions den Lauf „Images“ abwarten.
   *Prüfen:* Alle Schritte sind grün, und <https://hub.docker.com/r/soschlegel/home-inventory/tags> zeigt ohne Anmeldung `latest`. Ist das Repository dort privat, auf öffentlich stellen oder in Portainer eine Registry mit Zugang hinterlegen.

## 2. Stack umstellen

Stacks › `home-inventory`.

1. **Environment variables**, **Advanced mode***: Alles ersetzen durch den Inhalt von [`stack.env.example`](../stack.env.example), dann ausfüllen. Die alten Angaben `JWT_SECRET`, `JWT_REFRESH_SECRET` und `UPLOADS_DIR` entfallen.
2. **Repository reference** bleibt `refs/heads/main`, Compose-Datei `docker-compose.yml`, **GitOps updates** bleibt aus.
3. **Pull and redeploy** mit **Re-pull image and redeploy** und **Update**.
   *Prüfen:* Unter Containers sind nach etwa zwei Minuten `db`, `backup`, `app` und `worker` „healthy“.
4. Sind Container der alten App übrig (`postgres`, `backend`, `frontend`, `nginx`), dort löschen, **ohne** Volumes. `nginx` belegt sonst den Port.
5. <https://inventar.example.de> öffnen, mit Google anmelden, einen Gegenstand mit Foto anlegen.
   *Prüfen:* Das Vorschaubild erscheint.
6. Zweite Person zulassen: **Einstellungen › Zugang › Adresse freigeben**.

Nimmt der Reverse Proxy nur kleine Dateien an, dort die Grenze anheben (nginx: `client_max_body_size 30m`).

### Angaben

| Variable | Pflicht | Bedeutung |
|---|---|---|
| `DB_PASSWORD` | ja | frei wählbar; gilt ab dem ersten Start |
| `AUTH_URL` | ja | `https://inventar.example.de` |
| `AUTH_SECRET` | ja | mindestens 32 zufällige Zeichen; ein neuer Wert ist jederzeit möglich |
| `ADMIN_EMAILS` | ja | eigene Google-Adresse |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | ja | aus der Google Cloud Console |
| `PORT` | nein | Port auf dem Server, Vorgabe 3000; wie bisher lassen |
| `BACKUP_DIR` | nein | Ordner auf dem Server für Sicherungen, absoluter Pfad |
| `BACKUP_KEEP_DAYS` | nein | Aufbewahrung in Tagen, Vorgabe 30; drei Sicherungen bleiben immer |
| `IMAGE_TAG` | nein | bestimmte Version statt `latest` |
| `IMAGE`, `IMAGE_PULL` | nein | nur für ein selbst gebautes Image |

`AUTH_OIDC_…` nur für einen eigenen Anbieter, siehe README.

## 3. Altes entfernen

Erst nach einigen Tagen ohne Probleme:

- **Volumes:** `home-inventory_postgres_data` löschen. Behalten: `…_inventar_db`, `…_inventar_dateien`, `…_inventar_sicherung`.
- **Images:** `soschlegel/home-inventory-backend`, `-frontend`, `-nginx` und `postgres:16-alpine`, falls nichts anderes es nutzt.
- **Ordner auf dem Server:** `/opt/home-inventory/uploads`, falls vorhanden.

## 4. Aktualisieren und zurück

**Aktualisieren** geht von selbst: Nach jedem Stand auf `main` baut GitHub das Image, Watchtower holt es beim nächsten Durchgang (wie oft, steht in dessen Einstellung) und startet App, Worker und Sicherung neu. Sofort: **Pull and redeploy** mit **Re-pull image and redeploy**. Steht im [CHANGELOG](../CHANGELOG.md) „Stack neu ausrollen“, ist das nötig, weil Watchtower nur Images tauscht, nicht die Compose-Datei. Die Datenbank fasst Watchtower nicht an. Bringt die neue Version Migrationen mit, wird davor gesichert; ohne gelungene Sicherung startet sie nicht.

**Zurück auf die vorige Version:**

1. Bei Docker Hub unter Tags den vorletzten `sha-…` heraussuchen (oder bei GitHub die ersten sieben Zeichen des Commits).
2. Im Stack `IMAGE_TAG=sha-…` setzen und ausrollen.
   *Prüfen:* `app` ist „healthy“, die App geht.
3. Später `IMAGE_TAG` wieder entfernen, sonst bleibt der Stand stehen.

Migrationen ergänzen nur, deshalb läuft die vorige Version auch mit der neueren Datenbank. Nur wenn Daten beschädigt sind, zusätzlich wiederherstellen.

## 5. Sichern und wiederherstellen

Gesichert wird beim Start, dann täglich: Datenbank, Fotos und Dokumente. Ist `backup` „unhealthy“, ist die letzte Sicherung gescheitert; der Grund steht in seinem Log. Gute Sicherungen bleiben dabei liegen.

**Ohne `BACKUP_DIR` liegen die Sicherungen auf derselben Platte wie die Daten.** Besser einen Ordner angeben, der auf ein anderes Gerät kopiert wird. Beim Umstellen beginnt dort eine neue Reihe, die alte bleibt im Volume.

Befehle laufen in Containers › `backup` › **Console**, Befehl `/bin/ash`, **Connect**:

```sh
sicherung liste
sicherung jetzt
```

**Wiederherstellen:**

1. Unter Containers `app` und `worker` anhalten (**Stop**). `db` und `backup` laufen weiter.
2. In der Konsole von `backup`:

   ```sh
   sicherung liste
   sicherung wiederherstellen neueste
   ```

   Statt `neueste` geht jeder Name aus der Liste. Der jetzige Stand wird vorher gesichert, geändert wird alles oder nichts.
   *Prüfen:* Die letzte Zeile nennt „ist eingespielt“ und die Anzahl.
3. `app`, dann `worker` starten (**Start**).

**Auf einem neuen Server:** Sicherungsordner dorthin kopieren, Stack mit `BACKUP_DIR` auf diesen Ordner anlegen, dann wie oben. `backup` ist bis dahin „unhealthy“, weil die Datenbank leer ist, die Sicherungen aber nicht.

## 6. Häufige Fehler

| Anzeichen | Ursache und Abhilfe |
|---|---|
| Ausrollen bricht ab mit „… fehlt (…)“ | Diese Variable im Stack ausfüllen. |
| „port is already allocated“ | Container der alten App laufen noch: löschen (Abschnitt 2, Schritt 4). |
| Image nicht gefunden oder „access denied“ | Lauf „Images“ bei GitHub nicht fertig oder Repository bei Docker Hub privat. |
| `app`: „Die Anmeldung ist nicht richtig eingerichtet“ | Das Log nennt die fehlende oder falsche Angabe. |
| `app`: „Die Datenbank lehnt DB_PASSWORD ab“ | Das alte Passwort wieder eintragen. Ändern: in der Konsole von `db` `psql -U inventar -c '\password'`, dann denselben Wert im Stack. |
| `app`: „Warte auf die Sicherung davor“ oder „Keine Sicherung zustande gekommen“ | Log von `backup` lesen, meist voller Datenträger. Danach geht es von selbst weiter. |
| `app`: „Migration fehlgeschlagen“ | `IMAGE_TAG` auf die vorige Version setzen und ausrollen (`app` bleibt dabei noch „unhealthy“), dann `neueste` einspielen (Abschnitt 5). Stände mit gescheiterter Migration überspringt `neueste`. |
| Google meldet `redirect_uri_mismatch` | `AUTH_URL` und die Adresse in der Google Cloud Console vergleichen. |
| Anmeldung abgelehnt | Adresse steht weder in `ADMIN_EMAILS` noch unter **Einstellungen › Zugang**. |
| Fotos lassen sich nicht hochladen | Größengrenze des Reverse Proxys anheben. |
| Neuer Stand kommt nicht an | GitHub › Actions prüfen, dann das Log des Containers `watchtower` und ob `IMAGE_TAG` leer ist. Watchtower wird nicht mehr weiterentwickelt; versagt es nach einem Docker-Update, geht **Pull and redeploy** von Hand. |
