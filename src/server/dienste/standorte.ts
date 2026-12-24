// Standorte (Häuser, Wohnungen). Die Oberfläche blendet die Ebene aus, solange es nur einen gibt.

import { z } from "zod";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import * as feld from "./intern/felder";
import { sperreOrte, transaktion } from "./intern/transaktion";

const SCHEMA = z.object({ name: feld.name() });
const FEHLT = "Diesen Standort gibt es nicht mehr.";

export async function listeStandorte(akteur: Akteur) {
  verlangeLesen(akteur);
  const standorte = await db.standort.findMany({ orderBy: [{ reihenfolge: "asc" }, { name: "asc" }], include: { _count: { select: { raeume: true } } } });
  return standorte.map((s) => ({ id: s.id, name: s.name, version: s.version, raeume: s._count.raeume }));
}

export async function legeStandortAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const { name } = pruefe(SCHEMA, eingabe);
  return transaktion(async (tx) => {
    const letzter = await tx.standort.aggregate({ _max: { reihenfolge: true } });
    const { id } = await tx.standort.create({ data: { name, reihenfolge: (letzter._max.reihenfolge ?? 0) + 1 } });
    await auditEintrag(tx, akteur, "anlegen", "Standort", id, { name });
    return { id };
  });
}

export async function aktualisiereStandort(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { name } = pruefe(SCHEMA, eingabe);
  await transaktion(async (tx) => {
    const { count } = await tx.standort.updateMany({ where: { id, version }, data: { name, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.standort.findUnique({ where: { id } }), FEHLT);
    await auditEintrag(tx, akteur, "aendern", "Standort", id, { name });
  });
}

/** Nur ohne Räume, und einer bleibt immer. */
export async function loescheStandort(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  await transaktion(async (tx) => {
    await sperreOrte(tx, "aendern");
    const standort = await tx.standort.findUnique({ where: { id }, include: { _count: { select: { raeume: true } } } });
    if (!standort) throw new NichtGefundenFehler(FEHLT);
    pruefeLoeschbar(`Der Standort „${standort.name}“`, [[standort._count.raeume, "Raum", "Räume"]], true);
    if ((await tx.standort.count()) === 1) throw new RegelFehler("Der letzte Standort kann nicht gelöscht werden.");
    await tx.standort.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Standort", id, { name: standort.name });
  });
}
