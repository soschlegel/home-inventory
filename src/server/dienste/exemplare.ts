// Exemplare: wo wie viel von einem Gegenstand liegt. Umlagern, Mengen buchen, ausbuchen.

import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { istSpeicherbar, zeigeMenge } from "@/lib/menge";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { raeumeDateien } from "./intern/dateien";
import { EXEMPLAR_ANGABEN, gesperrtesExemplar, pruefeNichtAusgebucht, pruefeNichtVerliehen } from "./intern/exemplar";
import { raeumeHaken } from "./intern/einkaufsliste";
import * as feld from "./intern/felder";
import { exemplarOrt, ortSpalten } from "./intern/orte";
import { sperreOrte, sperreZeile, transaktion } from "./intern/transaktion";

const NEU = z.object({ menge: feld.menge, ort: feld.ort, ...EXEMPLAR_ANGABEN });
const AENDERN = z.object({ menge: feld.menge.optional(), ...EXEMPLAR_ANGABEN });
const UMLAGERN = z.object({ ort: feld.ort, menge: feld.wahlweiseMenge });

/** Weiteres Exemplar eines vorhandenen Gegenstands. */
export async function legeExemplarAn(akteur: Akteur, gegenstandId: string, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const { ort, ...daten } = pruefe(NEU, eingabe);
  return transaktion(async (tx) => {
    await sperreOrte(tx, "benutzen");
    if (!(await sperreZeile(tx, "Gegenstand", gegenstandId))) throw new NichtGefundenFehler("Diesen Gegenstand gibt es nicht mehr.");
    const { id } = await tx.exemplar.create({ data: { ...daten, ...(await ortSpalten(tx, ort)), gegenstandId } });
    await auditEintrag(tx, akteur, "anlegen", "Exemplar", id, { gegenstandId, menge: daten.menge });
    await raeumeHaken(tx);
    return { id };
  });
}

/** Ändert Menge und Angaben; den Ort ändert nur `lagereUm`. */
export async function aktualisiereExemplar(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(AENDERN, eingabe);
  await transaktion(async (tx) => {
    const alt = await gesperrtesExemplar(tx, id);
    if (alt.version !== version) throw new KonfliktFehler();
    if (daten.menge !== undefined && !alt.menge.equals(daten.menge)) {
      pruefeNichtAusgebucht(alt);
      pruefeNichtVerliehen(alt, "in der Menge geändert");
    }
    await tx.exemplar.update({ where: { id }, data: { ...daten, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "aendern", "Exemplar", id, { gegenstandId: alt.gegenstandId, von: alt.menge.toFixed(), nach: daten.menge ?? alt.menge.toFixed() });
    await raeumeHaken(tx);
  });
}

/**
 * Bucht etwas ab oder dazu („-1“, „2.5“). Ohne Basisversion: Die Änderung gilt gegenüber dem Stand in der Datenbank, zwei
 * gleichzeitige Entnahmen zählen darum beide.
 */
export async function bucheMenge(akteur: Akteur, id: string, aenderung: unknown): Promise<{ menge: string; version: number }> {
  verlangeSchreiben(akteur);
  const eingabe = pruefe(z.object({ aenderung: feld.aenderung }), { aenderung });
  return transaktion(async (tx) => {
    const alt = await gesperrtesExemplar(tx, id);
    pruefeNichtAusgebucht(alt);
    pruefeNichtVerliehen(alt, "in der Menge geändert");
    const neu = alt.menge.add(eingabe.aenderung).toFixed();
    if (neu.startsWith("-")) throw new RegelFehler(`Es sind nur noch ${zeigeMenge(alt.menge.toFixed(), alt.gegenstand.einheit)} da.`);
    if (!istSpeicherbar(neu)) throw new RegelFehler("Diese Menge ist zu groß.");
    const { version } = await tx.exemplar.update({ where: { id }, data: { menge: neu, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "buchen", "Exemplar", id, { gegenstandId: alt.gegenstandId, von: alt.menge.toFixed(), nach: neu });
    await raeumeHaken(tx);
    return { menge: neu, version };
  });
}

export interface Umlagerung {
  /** Exemplar am neuen Ort: dasselbe oder beim Teilen ein neues */
  id: string;
  version: number;
  /** Beim Teilen das Exemplar, von dem die Menge stammt */
  geteiltVon: string | null;
  /** Ortsschlüssel vor dem Umlagern */
  vorher: string;
}

/**
 * Lagert ein Exemplar um, mit `menge` nur einen Teil davon: Dann entsteht am Ziel ein neues Exemplar mit denselben Angaben.
 * Ohne `menge` oder mit der ganzen Menge zieht das Exemplar selbst um.
 */
export async function lagereUm(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<Umlagerung> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { ort, menge } = pruefe(UMLAGERN, eingabe);
  return transaktion(async (tx) => {
    await sperreOrte(tx, "benutzen");
    const alt = await gesperrtesExemplar(tx, id);
    pruefeNichtAusgebucht(alt);
    pruefeNichtVerliehen(alt, "umgelagert");
    if (menge && (Number(menge) === 0 || alt.menge.lessThan(menge))) {
      throw new EingabeFehler(
        { menge: Number(menge) === 0 ? "Bitte mehr als 0 angeben." : `Hier sind nur ${zeigeMenge(alt.menge.toFixed(), alt.gegenstand.einheit)}.` },
        Number(menge) === 0 ? "Bitte eine Menge über 0 angeben." : `Hier sind nur ${zeigeMenge(alt.menge.toFixed(), alt.gegenstand.einheit)}.`,
      );
    }
    if (alt.version !== version) throw new KonfliktFehler();
    const ziel = await ortSpalten(tx, ort);
    const vorher = exemplarOrt(alt);
    if (exemplarOrt(ziel) === vorher) throw new RegelFehler(vorher ? "Es liegt schon an diesem Ort." : "Es hat schon keinen Ort.");

    if (!menge || alt.menge.equals(menge)) {
      const neu = await tx.exemplar.update({ where: { id }, data: { ...ziel, version: { increment: 1 } } });
      await auditEintrag(tx, akteur, "umlagern", "Exemplar", id, { gegenstandId: alt.gegenstandId, menge: alt.menge.toFixed(), von: vorher, nach: exemplarOrt(ziel) });
      return { id, version: neu.version, geteiltVon: null, vorher };
    }

    if (alt.seriennummer) throw new RegelFehler("Ein Exemplar mit Seriennummer lässt sich nur als Ganzes umlagern.");
    await tx.exemplar.update({ where: { id }, data: { menge: alt.menge.sub(menge), version: { increment: 1 } } });
    const { zustand, kaufdatum, kaufpreisCent, kauflink, garantieBis, ablaufAm, notiz, gegenstandId } = alt;
    const teil = await tx.exemplar.create({
      data: { zustand, kaufdatum, kaufpreisCent, kauflink, garantieBis, ablaufAm, notiz, gegenstandId, menge, ...ziel },
    });
    await auditEintrag(tx, akteur, "teilen", "Exemplar", id, { gegenstandId, menge, von: vorher, nach: exemplarOrt(ziel), neu: teil.id });
    return { id: teil.id, version: teil.version, geteiltVon: id, vorher };
  });
}

/**
 * Macht ein Umlagern rückgängig: Ein ganzes Exemplar zieht an den alten Ort zurück, eine abgeteilte Menge kommt wieder zu dem
 * Exemplar, von dem sie stammt. Nur solange sich am umgelagerten Exemplar nichts geändert hat.
 */
export async function nimmUmlagernZurueck(akteur: Akteur, umlagerung: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const { id, version, geteiltVon, vorher } = pruefe(
    z.object({ id: feld.id(), version: z.number().int(), geteiltVon: feld.id().nullable(), vorher: z.string() }),
    umlagerung,
  );
  if (!geteiltVon) {
    await lagereUm(akteur, id, version, { ort: vorher });
    return;
  }
  await transaktion(async (tx) => {
    const [quelle, teil] = [await gesperrtesExemplar(tx, geteiltVon), await gesperrtesExemplar(tx, id)];
    // Die Teilung steht im AuditLog; ohne diese Prüfung ließen sich beliebige Exemplare verschmelzen und so löschen.
    const teilung = await tx.auditLog.findFirst({
      where: { objektArt: "Exemplar", objektId: geteiltVon, aktion: "teilen", details: { path: ["neu"], equals: id } },
    });
    if (!teilung) throw new NichtGefundenFehler("Dieses Umlagern gibt es nicht.");
    if (teil.version !== version) throw new KonfliktFehler("Inzwischen hat sich etwas geändert; Rückgängig geht nicht mehr.");
    for (const e of [quelle, teil]) {
      pruefeNichtAusgebucht(e);
      pruefeNichtVerliehen(e, "zusammengelegt");
    }
    if ((await tx.anhang.count({ where: { exemplarId: id } })) > 0) throw new RegelFehler("Am umgelagerten Teil hängen schon Dateien.");
    const menge = quelle.menge.add(teil.menge);
    if (menge.greaterThan(new Prisma.Decimal("999999999.999"))) throw new RegelFehler("Diese Menge ist zu groß.");
    await tx.exemplar.update({ where: { id: geteiltVon }, data: { menge, version: { increment: 1 } } });
    await tx.exemplar.delete({ where: { id } });
    await auditEintrag(tx, akteur, "teilen-rueckgaengig", "Exemplar", geteiltVon, { gegenstandId: quelle.gegenstandId, menge: teil.menge.toFixed(), teil: id });
  });
}

/** Bucht ein Exemplar aus (verbraucht, verschenkt, entsorgt); umkehrbar. */
export async function bucheAus(akteur: Akteur, id: string, baseVersion: unknown): Promise<{ version: number }> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  return transaktion(async (tx) => {
    const alt = await gesperrtesExemplar(tx, id);
    if (alt.ausgebuchtAm) throw new RegelFehler("Das Exemplar ist schon ausgebucht.");
    pruefeNichtVerliehen(alt, "ausgebucht");
    if (alt.version !== version) throw new KonfliktFehler();
    const neu = await tx.exemplar.update({ where: { id }, data: { ausgebuchtAm: new Date(), version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "ausbuchen", "Exemplar", id, { gegenstandId: alt.gegenstandId, menge: alt.menge.toFixed(), ort: exemplarOrt(alt) });
    return { version: neu.version };
  });
}

/** Holt ein ausgebuchtes Exemplar an seinen alten Ort zurück; gibt es den nicht mehr, hat es danach keinen. */
export async function holeZurueck(akteur: Akteur, id: string, baseVersion: unknown): Promise<{ version: number }> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  return transaktion(async (tx) => {
    // Der alte Ort zählt gleich wieder als belegt und darf bis dahin nicht verschwinden.
    await sperreOrte(tx, "benutzen");
    const alt = await gesperrtesExemplar(tx, id);
    if (!alt.ausgebuchtAm) throw new RegelFehler("Das Exemplar ist nicht ausgebucht.");
    if (alt.version !== version) throw new KonfliktFehler();
    const neu = await tx.exemplar.update({ where: { id }, data: { ausgebuchtAm: null, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "zurueckholen", "Exemplar", id, { gegenstandId: alt.gegenstandId, ort: exemplarOrt(alt) });
    await raeumeHaken(tx);
    return { version: neu.version };
  });
}

/** Endgültig, etwa nach einem Versehen beim Erfassen. Verbrauchtes wird stattdessen ausgebucht. */
export async function loescheExemplar(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  const dateien = await transaktion(async (tx) => {
    const alt = await gesperrtesExemplar(tx, id);
    pruefeNichtVerliehen(alt, "gelöscht");
    const anhaenge = await tx.anhang.findMany({ where: { exemplarId: id }, select: { sha256: true } });
    await tx.exemplar.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Exemplar", id, { gegenstandId: alt.gegenstandId, menge: alt.menge.toFixed(), ort: exemplarOrt(alt), anhaenge: anhaenge.length });
    return anhaenge.map((a) => a.sha256);
  });
  await raeumeDateien(dateien);
}
