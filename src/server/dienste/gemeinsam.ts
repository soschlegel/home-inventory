// Gemeinsame Helfer der Dienste (nur innerhalb von src/server verwenden).

import type { z } from "zod";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";

/** Prüft eine Eingabe gegen ein Schema; wirft EingabeFehler mit der ersten Meldung je Feld. */
export function pruefe<S extends z.ZodType>(schema: S, eingabe: unknown): z.output<S> {
  const ergebnis = schema.safeParse(eingabe);
  if (ergebnis.success) return ergebnis.data;
  const feldFehler: Record<string, string> = {};
  for (const problem of ergebnis.error.issues) feldFehler[problem.path.map(String).join(".") || "_"] ??= problem.message;
  throw new EingabeFehler(feldFehler);
}

/** Die Basisversion muss eine positive ganze Zahl sein (aus Formularen kommt sie als Text). */
export function pruefeVersion(baseVersion: unknown): number {
  const v = typeof baseVersion === "string" ? Number(baseVersion) : baseVersion;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) {
    throw new EingabeFehler({ baseVersion: "Die Version fehlt. Bitte die Seite neu laden." });
  }
  return v;
}

/**
 * Wertet das Ergebnis eines `updateMany({ where: { id, version: baseVersion } })` aus: Wurde nichts geändert, gibt es den
 * Eintrag nicht (404) oder jemand hat ihn inzwischen geändert (409).
 */
export async function pruefeAktualisiert(anzahl: number, existiert: () => Promise<unknown>, nichtGefunden: string): Promise<void> {
  if (anzahl > 0) return;
  if (await existiert()) throw new KonfliktFehler();
  throw new NichtGefundenFehler(nichtGefunden);
}

/** true bei Verletzung einer Eindeutigkeit (Prisma P2002). */
export function istDoppelt(fehler: unknown): boolean {
  return typeof fehler === "object" && fehler !== null && (fehler as { code?: string }).code === "P2002";
}

/** [Anzahl, Einzahl, Mehrzahl] */
export type Abhaengigkeit = [number, string, string];

/**
 * Wirft RegelFehler (422) mit den Anzahlen, wenn noch etwas daran hängt, z. B.
 * „Der Raum kann nicht gelöscht werden: Es hängen noch 2 Lagerorte und 1 Exemplar daran.“
 * Bei Orten mit `darin`: „… Darin sind noch 2 Lagerorte und 1 Exemplar.“
 */
export function pruefeLoeschbar(was: string, abhaengigkeiten: Abhaengigkeit[], darin = false): void {
  const belegt = abhaengigkeiten.filter(([n]) => n > 0);
  if (belegt.length === 0) return;
  const teile = belegt.map(([n, einzahl, mehrzahl]) => `${n} ${n === 1 ? einzahl : mehrzahl}`);
  const liste = teile.length === 1 ? teile[0] : `${teile.slice(0, -1).join(", ")} und ${teile.at(-1)}`;
  const einzeln = belegt.length === 1 && belegt[0][0] === 1;
  const grund = darin ? `Darin ${einzeln ? "ist" : "sind"} noch ${liste}.` : `Es ${einzeln ? "hängt" : "hängen"} noch ${liste} daran.`;
  throw new RegelFehler(`${was} kann nicht gelöscht werden: ${grund}`);
}
