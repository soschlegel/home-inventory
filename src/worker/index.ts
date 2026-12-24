// Hintergrund-Worker: holt Jobs aus der Warteschlange (Tabelle Job) und führt sie aus. Bei SIGINT oder SIGTERM wird der
// laufende Job noch abgeschlossen.

import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Lokal die .env lesen; ohne Datei kommt die Umgebung von außen.
try {
  process.loadEnvFile();
} catch {
  // keine .env
}

const PAUSE_MS = 2000;
const PLANEN_MS = 60_000;
/** Nach jedem gelungenen Durchgang aufgefrischt; daran erkennt docker/gesund.sh, dass der Worker arbeitet. */
const BEREIT = join(tmpdir(), "worker-bereit");

const { pruefeUmgebungBeimStart } = await import("@/server/umgebung");
try {
  pruefeUmgebungBeimStart();
} catch (fehler) {
  console.error(`\nStart abgebrochen: ${(fehler as Error).message}\n`);
  process.exit(1);
}

// Erst nach dem Laden der Umgebung importieren (DATABASE_URL).
const { db } = await import("@/server/db");
const { bearbeiteNaechstenJob } = await import("@/server/jobs/arbeiter");
const { registriereAlleJobArten } = await import("@/server/jobs/arten");
const { planeWartung } = await import("@/server/jobs/arten/wartung");

registriereAlleJobArten();

let laeuft = true;
let wecken: (() => void) | null = null;

function beenden(signal: string) {
  if (!laeuft) return;
  console.log(`Worker beendet sich (${signal}) …`);
  laeuft = false;
  wecken?.();
}

process.on("SIGINT", () => beenden("SIGINT"));
process.on("SIGTERM", () => beenden("SIGTERM"));

function pause(ms: number): Promise<void> {
  return new Promise((fertig) => {
    const t = setTimeout(fertig, ms);
    wecken = () => {
      clearTimeout(t);
      fertig();
    };
  });
}

console.log("Worker gestartet.");
let geplantAm = 0;

while (laeuft) {
  try {
    if (Date.now() - geplantAm >= PLANEN_MS) {
      geplantAm = Date.now();
      if (await planeWartung()) console.log("Wartung eingeplant.");
    }
    const ergebnis = await bearbeiteNaechstenJob();
    await writeFile(BEREIT, "");
    if (ergebnis !== "leer") {
      console.log(`Job bearbeitet: ${ergebnis}`);
      continue;
    }
  } catch (fehler) {
    // z. B. Datenbank kurz nicht erreichbar: warten und weiter
    console.error("Worker-Durchgang fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
  }
  await pause(PAUSE_MS);
}

await db.$disconnect();
console.log("Worker beendet.");
process.exit(0);
