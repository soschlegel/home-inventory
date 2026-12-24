// Transaktionen und Sperren der schreibenden Dienste.
//
// Reihenfolge, damit sich Transaktionen nicht gegenseitig blockieren: zuerst die Sperre der Orte, dann Zeilen von oben nach
// unten (Einkauf, Artikelgruppe, Gegenstand, Exemplar, Einkaufsposten), zuletzt ein Dateiinhalt (dateien.ts).

import { Prisma } from "@/generated/prisma/client";
import { RegelFehler } from "@/server/access/fehler";
import { db, type Tx } from "@/server/db";

/** Beliebige feste Zahl: Kennung der Sperre in dieser Datenbank. */
const ORTE = 20261224;
const EINKAUF = 20261226;

/**
 * `db.$transaction`; verweist die Eingabe auf einen gelöschten Eintrag, wird daraus eine verständliche Meldung. `dauerMs`: Frist
 * für Vorgänge, die auf Sperren warten oder Dateien schreiben.
 */
export async function transaktion<T>(ablauf: (tx: Tx) => Promise<T>, dauerMs?: number): Promise<T> {
  try {
    return await db.$transaction(ablauf, dauerMs ? { timeout: dauerMs, maxWait: dauerMs } : undefined);
  } catch (fehler) {
    if ((fehler as { code?: string } | null)?.code === "P2003") {
      throw new RegelFehler("Ein ausgewählter Eintrag wurde inzwischen gelöscht. Bitte neu wählen.");
    }
    throw fehler;
  }
}

/**
 * Sperre der Ortsstruktur bis zum Ende der Transaktion, als erste Anweisung aufrufen. `aendern` (umhängen, löschen) läuft
 * allein; `benutzen` (etwas ablegen, Unterort anlegen) gleichzeitig mit anderem Benutzen. So kann zwischen Prüfung und
 * Änderung weder ein Kreis entstehen noch ein Exemplar in einem Ort landen, der gerade gelöscht wird.
 */
export async function sperreOrte(tx: Tx, art: "aendern" | "benutzen"): Promise<void> {
  if (art === "aendern") await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ORTE}::bigint)`;
  else await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(${ORTE}::bigint)`;
}

/** Lässt nur einen zugleich einen Einkauf beginnen; so entstehen aus einem Doppeltipp keine zwei Entwürfe. */
export async function sperreEinkaufsbeginn(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${EINKAUF}::bigint)`;
}

/** Sperrt eine Zeile bis zum Ende der Transaktion; false, wenn es sie nicht gibt. Danach neu lesen. */
export async function sperreZeile(
  tx: Tx,
  tabelle: "Exemplar" | "Gegenstand" | "Artikelgruppe" | "Einheit" | "Lagerort" | "LagerortArt" | "Standort" | "Geschaeft" | "Einkauf" | "Einkaufsposten",
  id: string,
): Promise<boolean> {
  const zeilen = await tx.$queryRaw<unknown[]>`SELECT 1 FROM ${Prisma.raw(`"${tabelle}"`)} WHERE "id" = ${id} FOR UPDATE`;
  return zeilen.length > 0;
}
