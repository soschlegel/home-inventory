import { z } from "zod";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import * as feld from "./intern/felder";
import { sperreOrte, transaktion } from "./intern/transaktion";

const SCHEMA = z.object({
  name: feld.name(),
  etage: feld.zeile(60),
  symbol: feld.symbol,
  notiz: feld.text(),
  /** Fehlt er beim Anlegen, gilt der erste Standort. */
  standortId: feld.wahlweiseId,
});
const FEHLT = "Diesen Raum gibt es nicht mehr.";

export async function ladeRaum(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const raum = await db.raum.findUnique({
    where: { id },
    select: { id: true, name: true, etage: true, symbol: true, notiz: true, standortId: true, version: true },
  });
  if (!raum) throw new NichtGefundenFehler(FEHLT);
  return raum;
}

export async function legeRaumAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const { standortId, ...daten } = pruefe(SCHEMA, eingabe);
  return transaktion(async (tx) => {
    await sperreOrte(tx, "benutzen");
    const standort = standortId ?? (await tx.standort.findFirst({ orderBy: [{ reihenfolge: "asc" }, { name: "asc" }], select: { id: true } }))?.id;
    if (!standort) throw new NichtGefundenFehler("Es gibt noch keinen Standort.");
    const letzter = await tx.raum.aggregate({ where: { standortId: standort }, _max: { reihenfolge: true } });
    const { id } = await tx.raum.create({ data: { ...daten, standortId: standort, reihenfolge: (letzter._max.reihenfolge ?? 0) + 1 } });
    await auditEintrag(tx, akteur, "anlegen", "Raum", id, { name: daten.name });
    return { id };
  });
}

export async function aktualisiereRaum(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { standortId, ...daten } = pruefe(SCHEMA, eingabe);
  await transaktion(async (tx) => {
    await sperreOrte(tx, "benutzen");
    const { count } = await tx.raum.updateMany({
      where: { id, version },
      data: { ...daten, standortId: standortId ?? undefined, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.raum.findUnique({ where: { id } }), FEHLT);
    await auditEintrag(tx, akteur, "aendern", "Raum", id, { name: daten.name });
  });
}

/** Nur leer: ohne Lagerorte und ohne nicht ausgebuchte Exemplare. */
export async function loescheRaum(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  await transaktion(async (tx) => {
    await sperreOrte(tx, "aendern");
    const raum = await tx.raum.findUnique({
      where: { id },
      include: { _count: { select: { lagerorte: true, exemplare: { where: { ausgebuchtAm: null } } } } },
    });
    if (!raum) throw new NichtGefundenFehler(FEHLT);
    pruefeLoeschbar(`Der Raum „${raum.name}“`, [
      [raum._count.lagerorte, "Lagerort", "Lagerorte"],
      [raum._count.exemplare, "Exemplar", "Exemplare"],
    ], true);
    await tx.raum.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Raum", id, { name: raum.name });
  });
}
