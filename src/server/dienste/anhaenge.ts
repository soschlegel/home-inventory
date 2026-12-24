// Fotos und Dokumente an Gegenständen, Exemplaren und Lagerorten.

import { z } from "zod";
import type { Anhang } from "@/generated/prisma/client";
import { ANHANG_ARTEN, istBild, leseAnhangOrt, MAX_DATEI, MAX_JE_ORT, VORSCHAU_KANTEN, zeigeGroesse, type AnhangArt, type AnhangOrt, type VorschauKante } from "@/lib/anhang";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, ZuGrossFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { bereinigeBild, verkleinere } from "@/server/bilder";
import { erkenneTyp, sauberer } from "@/server/dateityp";
import { db, type Tx } from "@/server/db";
import { dateiPfad, leseDatei, schreibeVorlaeufig, sha256, uebernimm, verwirf, vorschauPfad } from "@/server/speicher";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { anOrt, objektArt, sichereHauptfoto, sperreAnhangOrt } from "./intern/anhang";
import { raeumeDateien, sperreInhalt } from "./intern/dateien";
import * as feld from "./intern/felder";
import { transaktion } from "./intern/transaktion";

const FEHLT = "Diesen Anhang gibt es nicht mehr.";
const art = z.enum(Object.keys(ANHANG_ARTEN) as [AnhangArt, ...AnhangArt[]], "Bitte eine Art wählen.");
const ANGABEN = { titel: feld.zeile(200), art: art.optional() };

export interface NeueDatei {
  inhalt: Uint8Array;
  dateiname: string;
  /** Ohne Angabe nach Inhalt und Ort vorgeschlagen */
  art?: string;
  titel?: string;
}

function pruefeAnhangOrt(ort: unknown): AnhangOrt {
  const ziel = typeof ort === "string" ? leseAnhangOrt(ort) : null;
  if (!ziel) throw new NichtGefundenFehler("Hier lässt sich nichts anhängen.");
  return ziel;
}

/** Bilder sind meist Fotos; ein PDF am Gegenstand ist meist die Anleitung, am einzelnen Exemplar die Rechnung. */
function vorschlag(ort: AnhangOrt, mimeTyp: string): AnhangArt {
  if (istBild(mimeTyp)) return "FOTO";
  return ({ gegenstand: "ANLEITUNG", exemplar: "RECHNUNG", lagerort: "SONSTIGES" } as const)[ort.art];
}

function pruefeArt(gewaehlt: AnhangArt, mimeTyp: string): void {
  if (gewaehlt === "FOTO" && !istBild(mimeTyp)) throw new EingabeFehler({ art: "Nur Bilder können Fotos sein." });
}

/**
 * Hängt eine Datei an einen Ort („gegenstand:<id>“ …). Hängt derselbe Inhalt dort schon, entsteht nichts Neues (`neu: false`);
 * ein zweiter Versuch nach einem Abbruch schadet darum nie.
 */
export async function legeAnhangAn(akteur: Akteur, ort: string, datei: NeueDatei): Promise<{ id: string; neu: boolean }> {
  verlangeSchreiben(akteur);
  const ziel = pruefeAnhangOrt(ort);
  const angaben = pruefe(z.object(ANGABEN), { titel: datei.titel, art: datei.art });
  if (datei.inhalt.length === 0) throw new RegelFehler("Die Datei ist leer.");
  if (datei.inhalt.length > MAX_DATEI) throw new ZuGrossFehler(`Die Datei ist größer als ${zeigeGroesse(MAX_DATEI)}.`);
  const mimeTyp = erkenneTyp(datei.inhalt);
  const gewaehlt = angaben.art ?? vorschlag(ziel, mimeTyp);
  pruefeArt(gewaehlt, mimeTyp);

  const inhalt = mimeTyp === "application/pdf" ? datei.inhalt : await bereinigeBild(datei.inhalt, mimeTyp);
  const hash = sha256(inhalt);
  const vorlaeufig = await schreibeVorlaeufig(inhalt);
  try {
    return await transaktion(async (tx) => {
      await sperreAnhangOrt(tx, ziel);
      await sperreInhalt(tx, hash);
      // Auch wenn es den Anhang schon gibt: Fehlt seine Datei auf der Platte, ist sie damit wieder da.
      await uebernimm(vorlaeufig, dateiPfad(hash));
      const wo = anOrt(ziel);
      const vorhanden = await tx.anhang.findFirst({ where: { ...wo, sha256: hash }, select: { id: true } });
      if (vorhanden) return { id: vorhanden.id, neu: false };
      const { _count, _max } = await tx.anhang.aggregate({ where: wo, _count: true, _max: { reihenfolge: true } });
      if (_count >= MAX_JE_ORT) throw new RegelFehler(`Hier hängen schon ${MAX_JE_ORT} Dateien, mehr geht nicht.`);
      const dateiname = sauberer(datei.dateiname ?? "", mimeTyp);
      const { id } = await tx.anhang.create({
        data: { ...wo, art: gewaehlt, titel: angaben.titel, dateiname, mimeTyp, groesse: inhalt.length, sha256: hash, reihenfolge: (_max.reihenfolge ?? -1) + 1 },
      });
      await sichereHauptfoto(tx, ziel);
      await auditEintrag(tx, akteur, "anlegen", "Anhang", id, { an: ort, dateiname, art: gewaehlt });
      return { id, neu: true };
    }, 30_000);
  } catch (fehler) {
    // Die Datei kann schon an ihrem Platz liegen, obwohl der Eintrag nicht zustande kam.
    await raeumeDateien([hash]);
    throw fehler;
  } finally {
    await verwirf(vorlaeufig);
  }
}

function ortVon(a: Pick<Anhang, "gegenstandId" | "exemplarId" | "lagerortId">): AnhangOrt {
  if (a.gegenstandId) return { art: "gegenstand", id: a.gegenstandId };
  return a.exemplarId ? { art: "exemplar", id: a.exemplarId } : { art: "lagerort", id: a.lagerortId! };
}

/** Sperrt den Ort eines Anhangs und liest ihn danach frisch. */
async function gesperrterAnhang(tx: Tx, id: string): Promise<{ anhang: Anhang; ort: AnhangOrt }> {
  const vorab = await tx.anhang.findUnique({ where: { id } });
  if (!vorab) throw new NichtGefundenFehler(FEHLT);
  const ort = ortVon(vorab);
  await sperreAnhangOrt(tx, ort);
  const anhang = await tx.anhang.findUnique({ where: { id } });
  if (!anhang) throw new NichtGefundenFehler(FEHLT);
  return { anhang, ort };
}

/** Ändert Titel und Art. Ist ein Hauptfoto danach kein Foto mehr, rückt das nächste nach. */
export async function aktualisiereAnhang(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(z.object(ANGABEN), eingabe);
  await transaktion(async (tx) => {
    const { anhang, ort } = await gesperrterAnhang(tx, id);
    if (anhang.version !== version) throw new KonfliktFehler();
    const neueArt = daten.art ?? anhang.art;
    pruefeArt(neueArt, anhang.mimeTyp);
    await tx.anhang.update({ where: { id }, data: { ...daten, hauptfoto: anhang.hauptfoto && neueArt === "FOTO", version: { increment: 1 } } });
    await sichereHauptfoto(tx, ort);
    await auditEintrag(tx, akteur, "aendern", "Anhang", id, { titel: daten.titel ?? null, art: neueArt });
  });
}

/** Macht ein Foto zum Hauptfoto seines Orts. Ohne Basisversion: Es zählt die letzte Wahl, Titel und Art bleiben unberührt. */
export async function setzeHauptfoto(akteur: Akteur, id: string): Promise<void> {
  verlangeSchreiben(akteur);
  await transaktion(async (tx) => {
    const { anhang, ort } = await gesperrterAnhang(tx, id);
    if (anhang.art !== "FOTO") throw new RegelFehler("Nur ein Foto kann das Hauptfoto sein.");
    if (anhang.hauptfoto) return;
    await tx.anhang.updateMany({ where: { ...anOrt(ort), hauptfoto: true }, data: { hauptfoto: false } });
    await tx.anhang.update({ where: { id }, data: { hauptfoto: true } });
    await auditEintrag(tx, akteur, "hauptfoto", "Anhang", id, { an: `${ort.art}:${ort.id}` });
  });
}

/** Neue Reihenfolge; `ids` nennt alle Anhänge des Orts. Kam inzwischen einer dazu oder weg, gilt sie nicht. */
export async function sortiereAnhaenge(akteur: Akteur, ort: string, ids: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const ziel = pruefeAnhangOrt(ort);
  const { ids: reihe } = pruefe(z.object({ ids: z.array(feld.id()).max(MAX_JE_ORT) }), { ids });
  await transaktion(async (tx) => {
    await sperreAnhangOrt(tx, ziel);
    const vorhanden = new Set((await tx.anhang.findMany({ where: anOrt(ziel), select: { id: true } })).map((a) => a.id));
    if (reihe.length !== vorhanden.size || new Set(reihe).size !== reihe.length || reihe.some((id) => !vorhanden.has(id))) throw new KonfliktFehler();
    for (const [reihenfolge, id] of reihe.entries()) await tx.anhang.update({ where: { id }, data: { reihenfolge } });
    await auditEintrag(tx, akteur, "sortieren", objektArt(ziel), ziel.id, { anhaenge: reihe });
  });
}

/** Löscht einen Anhang; seine Datei geht mit, wenn sie nirgends sonst hängt. Nach dem Hauptfoto rückt das nächste nach. */
export async function loescheAnhang(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  const hash = await transaktion(async (tx) => {
    const { anhang, ort } = await gesperrterAnhang(tx, id);
    await tx.anhang.delete({ where: { id } });
    await sichereHauptfoto(tx, ort);
    await auditEintrag(tx, akteur, "loeschen", "Anhang", id, { an: `${ort.art}:${ort.id}`, dateiname: anhang.dateiname, art: anhang.art });
    return anhang.sha256;
  });
  await raeumeDateien([hash]);
}

export interface AnhangDatei {
  dateiname: string;
  mimeTyp: string;
  /** Kennzeichnet genau diesen Inhalt, für ETag */
  kennung: string;
  /** Liest erst hier von der Platte: Kennt der Browser die Datei schon, ist das unnötig. */
  lese: () => Promise<Buffer<ArrayBuffer>>;
}

async function findeAnhang(id: string) {
  const anhang = await db.anhang.findUnique({ where: { id }, select: { dateiname: true, mimeTyp: true, sha256: true } });
  if (!anhang) throw new NichtGefundenFehler(FEHLT);
  return anhang;
}

async function leseOriginal(hash: string): Promise<Buffer<ArrayBuffer>> {
  const inhalt = await leseDatei(dateiPfad(hash));
  if (inhalt) return inhalt;
  console.error(`Datei ${hash} fehlt im Datenordner.`);
  throw new NichtGefundenFehler("Die Datei fehlt auf dem Server.");
}

export async function ladeAnhangDatei(akteur: Akteur, id: string): Promise<AnhangDatei> {
  verlangeLesen(akteur);
  const { dateiname, mimeTyp, sha256: hash } = await findeAnhang(id);
  return { dateiname, mimeTyp, kennung: hash, lese: () => leseOriginal(hash) };
}

/** Verkleinertes Bild als WebP; entsteht beim ersten Abruf und bleibt danach auf der Platte. */
export async function ladeAnhangVorschau(akteur: Akteur, id: string, kante: unknown): Promise<AnhangDatei> {
  verlangeLesen(akteur);
  const { dateiname, mimeTyp, sha256: hash } = await findeAnhang(id);
  const gewuenscht = VORSCHAU_KANTEN.find((k) => k === Number(kante));
  if (!gewuenscht) throw new EingabeFehler({ kante: `Möglich sind ${VORSCHAU_KANTEN.join(", ")}.` }, "Diese Größe gibt es nicht.");
  if (!istBild(mimeTyp)) throw new NichtGefundenFehler("Davon gibt es kein Vorschaubild.");
  return {
    dateiname: dateiname.replace(/\.[^.]*$/, ".webp"),
    mimeTyp: "image/webp",
    kennung: `${hash}-${gewuenscht}`,
    lese: async () => (await leseDatei(vorschauPfad(hash, gewuenscht))) ?? erzeugeVorschau(hash, gewuenscht),
  };
}

/** Gerade entstehende Vorschaubilder: Fragen mehrere zugleich danach, wird nur einmal gerechnet. */
const imEntstehen = new Map<string, Promise<Buffer<ArrayBuffer>>>();

function erzeugeVorschau(hash: string, kante: VorschauKante): Promise<Buffer<ArrayBuffer>> {
  const pfad = vorschauPfad(hash, kante);
  const laufend = imEntstehen.get(pfad);
  if (laufend) return laufend;
  const arbeit = (async () => {
    const bild = Buffer.from(await verkleinere(await leseOriginal(hash), kante));
    const vorlaeufig = await schreibeVorlaeufig(bild);
    try {
      await transaktion(async (tx) => {
        await sperreInhalt(tx, hash);
        // Inzwischen gelöscht: Die Vorschau bliebe sonst ohne Datei zurück.
        if ((await tx.anhang.count({ where: { sha256: hash } })) > 0) await uebernimm(vorlaeufig, pfad);
      });
    } finally {
      await verwirf(vorlaeufig);
    }
    return bild;
  })().finally(() => imEntstehen.delete(pfad));
  imEntstehen.set(pfad, arbeit);
  return arbeit;
}
