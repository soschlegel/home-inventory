# Hausinventar

Wissen, was wo im Haus liegt: Räume, Schränke, Regale und Kisten, darin Gegenstände mit Menge, Ablaufdatum und Mindestbestand.

**Stand:** Neuaufbau. Orte anlegen, Gegenstände erfassen, suchen, umlagern, Fotos und Dokumente anhängen und Einkaufen mit einer Liste je Geschäft geht; Verleih und Schnittstellen fehlen noch. Anmeldung mit Google und Betrieb in Portainer sind fertig. Was wann kommt, steht im [Entwurf](docs/entwurf.md#6-pakete).

## Entwickeln

Voraussetzungen: Node.js ab 22.12, Docker.

```bash
npm ci
cp .env.example .env
docker compose -f docker-compose.dev.yml up -d
npx prisma migrate dev
npm run beispieldaten   # wahlweise: ein Haushalt zum Ausprobieren
npm run dev
```

Danach <http://localhost:3500> öffnen und „Als Test-Admin anmelden“ wählen. Hintergrundarbeiten laufen mit `npm run worker` in einem zweiten Terminal.

Fotos und Dokumente landen im Ordner aus `DATA_DIR` (Vorgabe `daten/`, nicht in Git). Er gehört zusammen mit der Datenbank gesichert.

Betrieb in Portainer, Aktualisieren, Sichern und Wiederherstellen: [docs/betrieb.md](docs/betrieb.md).

Weitere Befehle und Regeln: [AGENTS.md](AGENTS.md). Änderungen: [CHANGELOG.md](CHANGELOG.md).

## Anmeldung einrichten

Hinein kommen nur zugelassene E-Mail-Adressen. Administratoren stehen in `ADMIN_EMAILS`, alle anderen gibt ein Administrator in der App unter **Einstellungen › Zugang** frei. Für die Entwicklung ist nichts davon nötig, dort gibt es die Test-Anmeldung.

### 1. Google Cloud Console

`<AUTH_URL>` steht für die Adresse der App, z. B. `https://inventar.example.de`.

1. <https://console.cloud.google.com> öffnen und oben ein Projekt wählen oder neu anlegen.
2. **Google Auth Platform › Branding** (Zustimmungsbildschirm): App-Name „Hausinventar“, eigene Adresse als Support- und Kontaktadresse.
3. **Zielgruppe:** „Extern“. Solange der Status „Test“ ist, müssen beide Google-Adressen dort als Testnutzer stehen. Alternativ „App veröffentlichen“: Die App fragt nur Name und E-Mail-Adresse ab, hinein kommt trotzdem nur, wer zugelassen ist.
4. **Clients › Client erstellen**, Typ „Webanwendung“, Name „Hausinventar“. Einen eigenen Client anlegen und nicht den einer anderen App mitbenutzen.
5. Unter **Autorisierte Weiterleitungs-URIs** genau eintragen: `<AUTH_URL>/api/auth/callback/google`. „Autorisierte JavaScript-Quellen“ bleibt leer.
6. Client-ID und Clientschlüssel kopieren. Den Schlüssel zeigt Google später womöglich nicht noch einmal.

Meldet Google `redirect_uri_mismatch`, weicht die eingetragene Adresse ab: https, Schreibweise und fehlenden Schrägstrich am Ende vergleichen.

### 2. Umgebungsvariablen

| Variable | Wert |
|---|---|
| `AUTH_URL` | Adresse der App mit https, ohne Pfad |
| `AUTH_SECRET` | mindestens 32 zufällige Zeichen, z. B. aus `openssl rand -base64 32` |
| `ADMIN_EMAILS` | eigene Google-Adresse; mehrere mit Komma |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | aus Schritt 1 |
| `AUTH_OIDC_ISSUER`, `AUTH_OIDC_ID`, `AUTH_OIDC_SECRET`, `AUTH_OIDC_NAME` | nur für einen eigenen OpenID-Connect-Anbieter, dann alle vier |

`DATABASE_URL` und `DATA_DIR` setzt im Betrieb das Image. Die übrigen Angaben des Stacks: [docs/betrieb.md](docs/betrieb.md). Fehlt im Betrieb etwas, startet die App nicht und nennt, was fehlt.

### 3. Weitere Person zulassen

1. Selbst mit Google anmelden.
2. **Einstellungen › Zugang › Adresse freigeben:** Google-Adresse der Person eintragen, Rolle „Bearbeiter“.
3. Die Person öffnet die App und meldet sich mit Google an. Eine Einladung verschickt die App nicht.

**Neues Google-Konto mit derselben Adresse:** Die App lehnt es zunächst ab. Bei einer freigegebenen Person den Zugang entziehen und neu freigeben. Bei einer Adresse aus `ADMIN_EMAILS` sie dort vorübergehend austragen, von einem anderen Administrator freigeben und wieder entziehen lassen, dann erneut eintragen.

**Eigener OpenID-Connect-Anbieter:** Er muss `email` und `email_verified: true` im ID-Token liefern. Weiterleitungs-URI: `<AUTH_URL>/api/auth/callback/oidc`.

Entziehen wirkt sofort, auch auf angemeldeten Geräten.

## Technik

Next.js, React, TypeScript, Tailwind CSS, Prisma, PostgreSQL 17, Auth.js und sharp.
