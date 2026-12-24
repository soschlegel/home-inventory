// Auswahllisten: Einheiten, Lagerort-Arten und Artikelgruppen; davon kann es hunderte geben, sie stehen seitenweise da. In Gebrauch lassen sie sich nicht löschen.

import { z } from "zod";
import { passt, suchWoerter } from "@/lib/suchtext";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { raeumeHaken } from "./intern/einkaufsliste";
import * as feld from "./intern/felder";
import { pruefeGruppenEinheit } from "./intern/gruppe";
import { namensOrdnung } from "./intern/orte";
import { seitenzahl } from "./intern/seiten";
import { sperreZeile, transaktion } from "./intern/transaktion";

/** Artikelgruppen je Seite */
const GRUPPEN_JE_SEITE = 20;

const EINHEIT = z.object({ name: feld.name(40), mehrzahl: feld.zeile(40) });
const ART = z.object({ name: feld.name(60), symbol: feld.symbol, farbe: feld.farbe });
const GRUPPE = z.object({ name: feld.name(), mindestbestand: feld.wahlweiseMenge });
const EINHEIT_FEHLT = "Diese Einheit gibt es nicht mehr.";
const ART_FEHLT = "Diese Lagerort-Art gibt es nicht mehr.";
const GRUPPE_FEHLT = "Diese Artikelgruppe gibt es nicht mehr.";

/** Einheiten und Lagerort-Arten nach Namen, mit der Zahl ihrer Verwendungen. */
export async function ladeListen(akteur: Akteur) {
  verlangeLesen(akteur);
  const [einheiten, arten] = await Promise.all([
    db.einheit.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { gegenstaende: true } } } }),
    db.lagerortArt.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { lagerorte: true } } } }),
  ]);
  return {
    einheiten: einheiten
      .map((e) => ({ id: e.id, name: e.name, mehrzahl: e.mehrzahl, version: e.version, verwendet: e._count.gegenstaende }))
      .sort((a, b) => namensOrdnung.compare(a.name, b.name)),
    arten: arten
      .map((a) => ({ id: a.id, name: a.name, symbol: a.symbol, farbe: a.farbe, version: a.version, verwendet: a._count.lagerorte }))
      .sort((a, b) => namensOrdnung.compare(a.name, b.name)),
  };
}

/** Artikelgruppen nach Namen, gefiltert und seitenweise; `insgesamt` und `unbenutzt` zählen über alle. */
export async function listeGruppen(akteur: Akteur, filter: { suche?: string; seite?: unknown; nurUnbenutzte?: boolean } = {}) {
  verlangeLesen(akteur);
  const alle = (await db.artikelgruppe.findMany({ include: { _count: { select: { gegenstaende: true } } } }))
    .map((g) => ({ id: g.id, name: g.name, mindestbestand: g.mindestbestand?.toFixed() ?? null, version: g.version, verwendet: g._count.gegenstaende }))
    .sort((a, b) => namensOrdnung.compare(a.name, b.name));
  const woerter = suchWoerter(filter.suche ?? "");
  const treffer = alle.filter((g) => passt(g.name, woerter) && (!filter.nurUnbenutzte || g.verwendet === 0));
  const seite = Math.min(seitenzahl(filter.seite), Math.max(1, Math.ceil(treffer.length / GRUPPEN_JE_SEITE)));
  return {
    eintraege: treffer.slice((seite - 1) * GRUPPEN_JE_SEITE, seite * GRUPPEN_JE_SEITE),
    gesamt: treffer.length,
    seite,
    jeSeite: GRUPPEN_JE_SEITE,
    insgesamt: alle.length,
    unbenutzt: alle.filter((g) => g.verwendet === 0).length,
  };
}

/** Technischer Schlüssel aus dem Namen; bleibt beim Umbenennen stehen. */
async function freierSchluessel(name: string, vergeben: (schluessel: string) => Promise<unknown>): Promise<string> {
  const basis =
    name.toLowerCase().replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue").replaceAll("ß", "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "eintrag";
  for (let nr = 1; ; nr++) {
    const schluessel = nr === 1 ? basis : `${basis}-${nr}`;
    if (!(await vergeben(schluessel))) return schluessel;
  }
}

/** Schreibt; ist der Name (auch gleichzeitig) schon vergeben, steht das am Feld. */
async function mitFreiemNamen<T>(ablauf: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await transaktion(ablauf);
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ name: "Diesen Namen gibt es schon." });
    throw fehler;
  }
}

function pruefeName(name: string, id: string | null, vorhanden: { id: string; name: string }[]): void {
  // „g“ und „G“ sind bei Einheiten verschiedene Zeichen, aber niemand meint damit Verschiedenes.
  if (vorhanden.some((v) => v.id !== id && v.name.toLowerCase() === name.toLowerCase())) {
    throw new EingabeFehler({ name: "Diesen Namen gibt es schon." });
  }
}

export async function legeEinheitAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const daten = pruefe(EINHEIT, eingabe);
  return mitFreiemNamen(async (tx) => {
    pruefeName(daten.name, null, await tx.einheit.findMany({ select: { id: true, name: true } }));
    const schluessel = await freierSchluessel(daten.name, (s) => tx.einheit.findUnique({ where: { schluessel: s } }));
    const { id } = await tx.einheit.create({ data: { ...daten, schluessel } });
    await auditEintrag(tx, akteur, "anlegen", "Einheit", id, { name: daten.name });
    return { id };
  });
}

export async function aktualisiereEinheit(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(EINHEIT, eingabe);
  await mitFreiemNamen(async (tx) => {
    pruefeName(daten.name, id, await tx.einheit.findMany({ select: { id: true, name: true } }));
    const { count } = await tx.einheit.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.einheit.findUnique({ where: { id } }), EINHEIT_FEHLT);
    await auditEintrag(tx, akteur, "aendern", "Einheit", id, { name: daten.name });
  });
}

export async function loescheEinheit(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  await transaktion(async (tx) => {
    if (!(await sperreZeile(tx, "Einheit", id))) throw new NichtGefundenFehler(EINHEIT_FEHLT);
    pruefeLoeschbar("Die Einheit", [[await tx.gegenstand.count({ where: { einheitId: id } }), "Gegenstand", "Gegenstände"]]);
    const { name } = await tx.einheit.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Einheit", id, { name });
  });
}

export async function legeArtAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const daten = pruefe(ART, eingabe);
  return mitFreiemNamen(async (tx) => {
    pruefeName(daten.name, null, await tx.lagerortArt.findMany({ select: { id: true, name: true } }));
    const schluessel = await freierSchluessel(daten.name, (s) => tx.lagerortArt.findUnique({ where: { schluessel: s } }));
    const { id } = await tx.lagerortArt.create({ data: { ...daten, schluessel } });
    await auditEintrag(tx, akteur, "anlegen", "LagerortArt", id, { name: daten.name });
    return { id };
  });
}

export async function aktualisiereArt(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(ART, eingabe);
  await mitFreiemNamen(async (tx) => {
    pruefeName(daten.name, id, await tx.lagerortArt.findMany({ select: { id: true, name: true } }));
    const { count } = await tx.lagerortArt.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.lagerortArt.findUnique({ where: { id } }), ART_FEHLT);
    await auditEintrag(tx, akteur, "aendern", "LagerortArt", id, { name: daten.name });
  });
}

export async function loescheArt(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  await transaktion(async (tx) => {
    if (!(await sperreZeile(tx, "LagerortArt", id))) throw new NichtGefundenFehler(ART_FEHLT);
    pruefeLoeschbar("Die Lagerort-Art", [[await tx.lagerort.count({ where: { artId: id } }), "Lagerort", "Lagerorte"]]);
    const { name } = await tx.lagerortArt.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "LagerortArt", id, { name });
  });
}

export async function legeGruppeAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const daten = pruefe(GRUPPE, eingabe);
  return mitFreiemNamen(async (tx) => {
    const { id } = await tx.artikelgruppe.create({ data: daten });
    await auditEintrag(tx, akteur, "anlegen", "Artikelgruppe", id, { name: daten.name });
    return { id };
  });
}

export async function aktualisiereGruppe(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(GRUPPE, eingabe);
  await mitFreiemNamen(async (tx) => {
    const { count } = await tx.artikelgruppe.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.artikelgruppe.findUnique({ where: { id } }), GRUPPE_FEHLT);
    await pruefeGruppenEinheit(tx, id, "mindestbestand");
    await auditEintrag(tx, akteur, "aendern", "Artikelgruppe", id, { name: daten.name, mindestbestand: daten.mindestbestand ?? null });
    await raeumeHaken(tx);
  });
}

/**
 * Legt eine doppelte Gruppe mit einer anderen zusammen: Gegenstände und Posten der Einkaufsliste ziehen um, die erste Gruppe ist
 * danach weg. Der Mindestbestand der bleibenden gilt; hat sie keinen, übernimmt sie den der anderen. Nicht umkehrbar.
 */
export async function legeGruppenZusammen(akteur: Akteur, id: string, inId: unknown): Promise<void> {
  verlangeVerwalten(akteur);
  if (typeof inId !== "string" || !inId) throw new EingabeFehler({ inId: "Bitte eine Gruppe wählen." });
  if (id === inId) throw new EingabeFehler({ inId: "Bitte eine andere Gruppe wählen." });
  await transaktion(async (tx) => {
    for (const g of [id, inId].sort()) if (!(await sperreZeile(tx, "Artikelgruppe", g))) throw new NichtGefundenFehler(GRUPPE_FEHLT);
    const [weg, ziel] = [await tx.artikelgruppe.findUniqueOrThrow({ where: { id } }), await tx.artikelgruppe.findUniqueOrThrow({ where: { id: inId } })];
    const { count } = await tx.gegenstand.updateMany({ where: { gruppeId: id }, data: { gruppeId: inId, version: { increment: 1 } } });
    await tx.artikelgruppe.update({ where: { id: inId }, data: { mindestbestand: ziel.mindestbestand ?? weg.mindestbestand, version: { increment: 1 } } });
    try {
      await pruefeGruppenEinheit(tx, inId, "inId");
    } catch (fehler) {
      // Die Meldung am Feld nennt den Grund; hier ist sie die ganze Antwort.
      if (fehler instanceof EingabeFehler) throw new RegelFehler(`Zusammenlegen geht nicht: ${fehler.feldFehler.inId}`);
      throw fehler;
    }
    // Je Gruppe gibt es höchstens einen offenen Posten: Steht die bleibende schon auf der Liste, gilt ihrer.
    const [alt, neu] = await Promise.all([id, inId].map((gruppeId) => tx.einkaufsposten.findFirst({ where: { gruppeId, erledigtAm: null } })));
    if (alt && neu) {
      if (alt.vonHand && !neu.vonHand) await tx.einkaufsposten.update({ where: { id: neu.id }, data: { vonHand: true, menge: alt.menge, geschaeftId: alt.geschaeftId, version: { increment: 1 } } });
      await tx.einkaufsposten.delete({ where: { id: alt.id } });
    }
    await tx.einkaufsposten.updateMany({ where: { gruppeId: id }, data: { gruppeId: inId } });
    await tx.artikelgruppe.delete({ where: { id } });
    await raeumeHaken(tx);
    await auditEintrag(tx, akteur, "zusammenlegen", "Artikelgruppe", inId, { name: ziel.name, aufgeloest: weg.name, gegenstaende: count });
  });
}

export async function loescheGruppe(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  await transaktion(async (tx) => {
    if (!(await sperreZeile(tx, "Artikelgruppe", id))) throw new NichtGefundenFehler(GRUPPE_FEHLT);
    pruefeLoeschbar("Die Artikelgruppe", [[await tx.gegenstand.count({ where: { gruppeId: id } }), "Gegenstand", "Gegenstände"]]);
    const { name } = await tx.artikelgruppe.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Artikelgruppe", id, { name });
  });
}
