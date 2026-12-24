// Geschäfte und welcher Gegenstand wo zu haben ist.

import { z } from "zod";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { GESCHAEFTE_ORDNUNG } from "./intern/einkaufsliste";
import * as feld from "./intern/felder";
import { schreibeGeschaefte } from "./intern/geschaeft";
import { sperreZeile, transaktion } from "./intern/transaktion";

const REIHENFOLGE = "Bitte eine ganze Zahl angeben.";
const GESCHAEFT = z.object({
  name: feld.name(60),
  reihenfolge: z.preprocess((v) => (typeof v === "string" ? (v.trim() === "" ? undefined : Number(v)) : v), z.number(REIHENFOLGE).int(REIHENFOLGE).min(0, REIHENFOLGE).max(9999, "Höchstens 9999.").optional()),
});
const FEHLT = "Dieses Geschäft gibt es nicht mehr.";

/** Alle Geschäfte in ihrer Reihenfolge mit der Zahl ihrer Gegenstände. */
export async function listeGeschaefte(akteur: Akteur) {
  verlangeLesen(akteur);
  const geschaefte = await db.geschaeft.findMany({
    orderBy: GESCHAEFTE_ORDNUNG,
    include: { _count: { select: { gegenstaende: true, einkaeufe: true, posten: { where: { erledigtAm: null } } } } },
  });
  return geschaefte.map((g) => ({
    id: g.id,
    name: g.name,
    reihenfolge: g.reihenfolge,
    version: g.version,
    gegenstaende: g._count.gegenstaende,
    unbenutzt: g._count.gegenstaende + g._count.einkaeufe + g._count.posten === 0,
  }));
}

async function mitFreiemNamen<T>(ablauf: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await transaktion(ablauf);
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ name: "Dieses Geschäft gibt es schon." });
    throw fehler;
  }
}

export async function legeGeschaeftAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const daten = pruefe(GESCHAEFT, eingabe);
  return mitFreiemNamen(async (tx) => {
    const reihenfolge = daten.reihenfolge ?? ((await tx.geschaeft.aggregate({ _max: { reihenfolge: true } }))._max.reihenfolge ?? 0) + 1;
    const { id } = await tx.geschaeft.create({ data: { name: daten.name, reihenfolge } });
    await auditEintrag(tx, akteur, "anlegen", "Geschaeft", id, { name: daten.name });
    return { id };
  });
}

export async function aktualisiereGeschaeft(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(GESCHAEFT, eingabe);
  await mitFreiemNamen(async (tx) => {
    const { count } = await tx.geschaeft.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.geschaeft.findUnique({ where: { id } }), FEHLT);
    await auditEintrag(tx, akteur, "aendern", "Geschaeft", id, { name: daten.name });
  });
}

/** Nur unbenutzt: ohne Gegenstände, Einkäufe und offene Posten. */
export async function loescheGeschaeft(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  await transaktion(async (tx) => {
    if (!(await sperreZeile(tx, "Geschaeft", id))) throw new NichtGefundenFehler(FEHLT);
    pruefeLoeschbar("Das Geschäft", [
      [await tx.gegenstandGeschaeft.count({ where: { geschaeftId: id } }), "Gegenstand", "Gegenstände"],
      [await tx.einkauf.count({ where: { geschaeftId: id } }), "Einkauf", "Einkäufe"],
      [await tx.einkaufsposten.count({ where: { geschaeftId: id, erledigtAm: null } }), "Eintrag der Einkaufsliste", "Einträge der Einkaufsliste"],
    ]);
    const { name } = await tx.geschaeft.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Geschaeft", id, { name });
  });
}

/** „Gibt es bei“ eines Gegenstands: genau diese Geschäfte. */
export async function setzeGeschaefte(akteur: Akteur, gegenstandId: string, geschaeftIds: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const { ids } = pruefe(z.object({ ids: feld.ids }), { ids: geschaeftIds });
  await transaktion(async (tx) => {
    if (!(await sperreZeile(tx, "Gegenstand", gegenstandId))) throw new NichtGefundenFehler("Diesen Gegenstand gibt es nicht mehr.");
    await schreibeGeschaefte(tx, gegenstandId, ids ?? []);
    await auditEintrag(tx, akteur, "geschaefte", "Gegenstand", gegenstandId, { geschaeftIds: ids ?? [] });
  });
}
