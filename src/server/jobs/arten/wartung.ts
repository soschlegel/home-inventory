// Tägliche Wartung: abgelaufene Sitzungen, alte erledigte Jobs und verwaiste Dateien löschen.

import { db } from "@/server/db";
import { raeumeVerwaiste } from "@/server/dienste/intern/dateien";
import type { JobArt } from "../registry";
import { legeJobAn } from "../warteschlange";

export const JOB_WARTUNG = "wartung";

const TAG_MS = 24 * 60 * 60 * 1000;
/** Erledigte Jobs bleiben so lange nachlesbar; gescheiterte (FEHLER) bleiben stehen. */
const JOBS_AUFHEBEN_MS = 30 * TAG_MS;

/** Plant die Wartung ein, wenn die letzte mindestens einen Tag her ist. */
export async function planeWartung(jetzt = new Date()): Promise<boolean> {
  const letzte = await db.job.findFirst({
    where: { typ: JOB_WARTUNG, erstelltAm: { gt: new Date(jetzt.getTime() - TAG_MS) } },
    select: { id: true },
  });
  if (letzte) return false;
  return (await db.$transaction((tx) => legeJobAn(tx, JOB_WARTUNG, { objekt: "taeglich" }))).neu;
}

export const wartung: JobArt = {
  async ausfuehren() {
    const jetzt = Date.now();
    await db.session.deleteMany({ where: { expires: { lt: new Date(jetzt) } } });
    await db.job.deleteMany({ where: { status: "FERTIG", geaendertAm: { lt: new Date(jetzt - JOBS_AUFHEBEN_MS) } } });
    await raeumeVerwaiste();
  },
};
