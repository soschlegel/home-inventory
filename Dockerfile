# syntax=docker/dockerfile:1

# Ein Image für App, Worker und Sicherung; welche Aufgabe es übernimmt, sagt docker/start.sh (server, worker, backup).
# Keine Geheimnisse: Alle Werte kommen zur Laufzeit aus der Umgebung. Dependabot hebt Tag und Digest an.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS basis
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM basis AS bau
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm run build:worker

# Prisma-CLI für die Migrationen beim Start: nur `prisma` in der Version der Lock-Datei, ohne Studio und `prisma dev`.
# `validate` prüft am Ende, dass sie noch startet.
FROM basis AS prisma-cli
WORKDIR /opt/prisma
COPY package.json package-lock.json docker/prisma-cli-schlank.mjs /tmp/
RUN node -e "const v=require('/tmp/package-lock.json').packages['node_modules/prisma'].version;const o=require('/tmp/package.json').overrides;require('fs').writeFileSync('package.json',JSON.stringify({private:true,dependencies:{prisma:v},overrides:o}))" \
  && npm install --omit=dev --no-audit --no-fund \
  && node /tmp/prisma-cli-schlank.mjs /opt/prisma
COPY docker/prisma.config.mjs ./
COPY prisma ./prisma
RUN node node_modules/prisma/build/index.js validate --config prisma.config.mjs

FROM basis AS laufzeit
# pg_dump, pg_restore und psql: dieselbe Hauptversion wie der Dienst db in docker-compose.yml.
RUN apk add --no-cache postgresql17-client \
  && addgroup -S -g 1001 inventar && adduser -S -u 1001 -G inventar inventar \
  && mkdir -p /daten /sicherung /app/.next/cache && chown inventar:inventar /daten /sicherung /app/.next/cache
ENV NODE_ENV=production \
    PRISMA_HIDE_UPDATE_MESSAGE=1 \
    CHECKPOINT_DISABLE=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATA_DIR=/daten
COPY --from=prisma-cli /opt/prisma /opt/prisma
COPY --from=bau /app/.next/standalone ./
COPY --from=bau /app/.next/static ./.next/static
COPY --from=bau /app/dist/worker.mjs ./
COPY docker/sicherung.mjs ./
COPY docker/start.sh docker/gesund.sh docker/sicherung /usr/local/bin/
RUN chmod 755 /usr/local/bin/start.sh /usr/local/bin/gesund.sh /usr/local/bin/sicherung

USER inventar
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=6s --retries=3 --start-period=10m CMD ["gesund.sh"]
ENTRYPOINT ["start.sh"]
CMD ["server"]
