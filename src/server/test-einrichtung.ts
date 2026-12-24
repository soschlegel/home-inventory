// Läuft einmal vor allen Tests (vitest.config.ts): bringt die Test-Datenbank auf den Stand der Migrationen. Danach verschwindet der
// Datenordner des Laufs.

import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";

export default function einrichten(): () => void {
  const aufraeumen = () => rmSync(process.env.INVENTAR_TEST_DATEN!, { recursive: true, force: true });
  const url = process.env.DATABASE_URL_TEST;
  if (!url) {
    console.warn("DATABASE_URL_TEST fehlt: Datenbank-Tests werden übersprungen.");
    return aufraeumen;
  }
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  return aufraeumen;
}
