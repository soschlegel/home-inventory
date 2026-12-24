import { config as ladeEnv } from "dotenv";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Datenbank-Tests laufen ausschließlich gegen DATABASE_URL_TEST (aus der Umgebung oder .env). Fehlt sie, bleibt
// DATABASE_URL leer und die Datenbank-Tests werden übersprungen.
ladeEnv({ quiet: true });
const testUrl = process.env.DATABASE_URL_TEST ?? "";
// Eigener Datenordner je Lauf; src/server/test-einrichtung.ts löscht ihn danach.
process.env.INVENTAR_TEST_DATEN = join(tmpdir(), `inventar-test-${process.pid}`);

// Die Tests setzen selbst, was sie zur Anmeldung brauchen; Echtes aus der .env bleibt draußen.
const ohneAnmeldung = Object.fromEntries(Object.keys(process.env).filter((n) => /^(AUTH_|APP_URL$|ADMIN_EMAILS$)/.test(n)).map((n) => [n, ""]));

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts", ".claude/skills/**/*.test.ts"],
    environment: "node",
    env: { ...ohneAnmeldung, DATABASE_URL: testUrl, DATABASE_URL_TEST: testUrl, DATA_DIR: process.env.INVENTAR_TEST_DATEN },
    // next-auth bindet „next/server“ ohne Endung ein; das löst nur Vite auf, nicht Node.
    server: { deps: { inline: ["next-auth"] } },
    globalSetup: ["src/server/test-einrichtung.ts"],
    // Jeder Datenbank-Test leert die Test-Datenbank; Dateien deshalb nacheinander.
    fileParallelism: false,
  },
});
