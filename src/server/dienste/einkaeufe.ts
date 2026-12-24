// Einkäufe: als Entwurf anlegen, prüfen, einbuchen, zurücknehmen. Die Zeilen können von der Einkaufsliste, von Hand oder später
// von einem Kassenbon kommen; Prüfen und Buchen kennen ihre Herkunft nicht.

import { z } from "zod";
import type { Einkauf } from "@/generated/prisma/client";
import type { GeschaeftName, PostenArt } from "@/lib/einkauf";
import { alsDatum, alsTag, heuteInBerlin } from "@/lib/datum";
import { istSpeicherbar, type EinheitName } from "@/lib/menge";
import { leseOrt, ortSchluessel, type OrtAnzeige } from "@/lib/ort";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { findeAehnliche } from "./gegenstaende";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { erledigePosten, findePassendesExemplar, leseUeblicheOrte } from "./intern/einkauf";
import { leseEinkaufsliste, raeumeHaken } from "./intern/einkaufsliste";
import * as feld from "./intern/felder";
import { exemplarOrt, leseOrtAnzeigen, namensOrdnung, ortSpalten } from "./intern/orte";
import { SEITE, seitenzahl, type Seite } from "./intern/seiten";
import { sperreEinkaufsbeginn, sperreOrte, sperreZeile, transaktion } from "./intern/transaktion";

const FEHLT = "Diesen Einkauf gibt es nicht mehr.";
const GRUPPE_OFFEN = "Bitte eine Sorte wählen.";

const ZEILE = z.object({
  /** Bezeichnung, etwa der Text vom Bon; ohne sie gilt der Name des Gegenstands */
  text: feld.zeile(200),
  gegenstandId: feld.wahlweiseId,
  menge: feld.kaufMenge,
  /** Ortsschlüssel; fehlt er, gilt der übliche Ort */
  ort: feld.ort.optional(),
  ablaufAm: feld.tag,
  postenId: feld.wahlweiseId,
});
const EINKAUF = z.object({ geschaeftId: feld.wahlweiseId, datum: feld.tag, zeilen: z.array(ZEILE, "Es fehlen die Waren.").max(300, "Höchstens 300 Zeilen.") });
type ZeileEingabe = z.output<typeof ZEILE>;

export interface EinkaufZeile {
  text: string;
  gegenstand: { id: string; name: string; einheit: EinheitName } | null;
  menge: string | null;
  /** Ortsschlüssel; „“ = kein Ort */
  ort: string;
  ablaufAm: string | null;
  postenId: string | null;
  postenArt: PostenArt | null;
  /** Auswahl, wenn der Posten eine Gruppe ist */
  sorten: { id: string; name: string; einheit: EinheitName }[];
  /** was vor dem Einbuchen noch fehlt */
  problem: string | null;
}

/** Ergänzt Zeilen um Namen, Einheit, Sorten und den üblichen Ort und sagt, was noch fehlt. Ändert nichts. */
async function pruefeZeilen(tx: Tx | typeof db, zeilen: ZeileEingabe[]): Promise<EinkaufZeile[]> {
  const ids = (werte: (string | null | undefined)[]) => [...new Set(werte.filter((w) => typeof w === "string"))];
  const posten = new Map((await tx.einkaufsposten.findMany({ where: { id: { in: ids(zeilen.map((z) => z.postenId)) } } })).map((p) => [p.id, p]));
  const gruppen = ids([...posten.values()].map((p) => p.gruppeId));
  // Ohne Zuordnung hilft der genaue Name, z. B. bei Zeilen von einem Bon.
  const namen = ids(zeilen.filter((z) => !z.gegenstandId && !z.postenId).map((z) => z.text?.toLowerCase()));
  const gleichnamige = namen.length > 0 ? await tx.$queryRaw<{ id: string; name: string }[]>`SELECT "id", lower("name") AS name FROM "Gegenstand" WHERE lower("name") = ANY(${namen})` : [];
  const zuName = (text: string | null | undefined) => {
    const treffer = gleichnamige.filter((g) => g.name === text?.toLowerCase());
    return treffer.length === 1 ? treffer[0].id : null;
  };
  const zugeordnet = zeilen.map((z) => z.gegenstandId ?? (z.postenId ? posten.get(z.postenId)?.gegenstandId : zuName(z.text)));
  const gegenstaende = await tx.gegenstand.findMany({
    where: { OR: [{ id: { in: ids(zugeordnet) } }, { gruppeId: { in: gruppen } }] },
    select: { id: true, name: true, gruppeId: true, einheit: { select: { name: true, mehrzahl: true } } },
  });
  const orte = await leseUeblicheOrte(tx, ids(zugeordnet));
  return zeilen.map((zeile, i) => {
    const g = gegenstaende.find((x) => x.id === zugeordnet[i]);
    const p = zeile.postenId ? posten.get(zeile.postenId) : undefined;
    const sorten = p?.gruppeId ? gegenstaende.filter((x) => x.gruppeId === p.gruppeId).sort((a, b) => namensOrdnung.compare(a.name, b.name)) : [];
    return {
      text: zeile.text ?? g?.name ?? "Ohne Namen",
      gegenstand: g ? { id: g.id, name: g.name, einheit: g.einheit } : null,
      menge: zeile.menge ?? null,
      ort: zeile.ort === undefined ? (g ? (orte.get(g.id) ?? "") : "") : zeile.ort ? ortSchluessel(zeile.ort.art, zeile.ort.id) : "",
      ablaufAm: zeile.ablaufAm ? alsTag(zeile.ablaufAm) : null,
      postenId: p?.id ?? null,
      postenArt: p ? (p.gruppeId ? "gruppe" : p.gegenstandId ? "gegenstand" : "frei") : null,
      sorten: sorten.map(({ id, name, einheit }) => ({ id, name, einheit })),
      problem: !g ? (zugeordnet[i] ? "Diesen Gegenstand gibt es nicht mehr." : p?.gruppeId ? GRUPPE_OFFEN : null) : !zeile.menge ? "Bitte eine Menge angeben." : null,
    };
  });
}

/**
 * Prüft Zeilen beliebiger Herkunft, ohne etwas zu ändern: was schon zugeordnet ist, der übliche Ort und Vorschläge für
 * Unbekanntes.
 */
export async function pruefeEinkauf(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const { zeilen } = pruefe(EINKAUF, eingabe);
  const geprueft = await pruefeZeilen(db, zeilen);
  return Promise.all(
    geprueft.map(async (zeile) => ({
      ...zeile,
      vorschlaege: zeile.gegenstand || zeile.postenId ? [] : (await findeAehnliche(akteur, zeile.text)).map(({ id, name }) => ({ id, name })),
    })),
  );
}

async function pruefeGeschaeft(tx: Tx, id: string | null | undefined): Promise<void> {
  if (id && !(await tx.geschaeft.findUnique({ where: { id }, select: { id: true } }))) throw new RegelFehler("Dieses Geschäft gibt es nicht mehr. Bitte neu wählen.");
}

/** Ersetzt alle Zeilen eines Entwurfs. `kennungen`: Stand der Haken bei der Übernahme, je Posten. */
async function schreibeZeilen(tx: Tx, einkaufId: string, zeilen: EinkaufZeile[], kennungen: Map<string, string | null>): Promise<void> {
  await tx.einkaufszeile.deleteMany({ where: { einkaufId } });
  const daten = [];
  for (const [reihenfolge, zeile] of zeilen.entries()) {
    daten.push({
      einkaufId, reihenfolge, text: zeile.text, gegenstandId: zeile.gegenstand?.id ?? null, menge: zeile.menge, ...(await ortSpalten(tx, leseOrt(zeile.ort))),
      ablaufAm: zeile.ablaufAm ? alsDatum(zeile.ablaufAm) : null, postenId: zeile.postenId, postenKennung: (zeile.postenId && kennungen.get(zeile.postenId)) ?? null,
    });
  }
  await tx.einkaufszeile.createMany({ data: daten });
}

const heute = () => alsDatum(heuteInBerlin())!;

/** Neuer Entwurf aus Zeilen beliebiger Herkunft. */
export async function legeEinkaufAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const { geschaeftId, datum, zeilen } = pruefe(EINKAUF, eingabe);
  return transaktion(async (tx) => {
    await sperreOrte(tx, "benutzen");
    await pruefeGeschaeft(tx, geschaeftId);
    const { id } = await tx.einkauf.create({ data: { geschaeftId, datum: datum ?? heute() } });
    await schreibeZeilen(tx, id, await pruefeZeilen(tx, zeilen), new Map());
    await auditEintrag(tx, akteur, "anlegen", "Einkauf", id, { geschaeftId: geschaeftId ?? null, zeilen: zeilen.length });
    return { id };
  });
}

/**
 * Beginnt das Einbuchen für ein Geschäft: Entwurf mit allem, was dort (oder in der Sicht „Alles“) abgehakt ist. Gibt es schon einen
 * Entwurf, geht es darin weiter; seitdem geänderte Haken zieht er nach. `alle` nimmt auch das in anderen Geschäften Abgehakte.
 */
export async function starteEinkauf(akteur: Akteur, geschaeftId: string | null, alle?: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  return transaktion(async (tx) => {
    await sperreEinkaufsbeginn(tx);
    await sperreOrte(tx, "benutzen");
    await pruefeGeschaeft(tx, geschaeftId);
    const entwuerfe = await tx.einkauf.findMany({ where: { stand: "ENTWURF" }, orderBy: { erstelltAm: "asc" }, include: { zeilen: { orderBy: { reihenfolge: "asc" }, include: { posten: true } } } });
    const vorhanden = entwuerfe.find((e) => e.geschaeftId === geschaeftId);
    if (vorhanden) await sperreZeile(tx, "Einkauf", vorhanden.id);
    const woanders = new Set(entwuerfe.filter((e) => e !== vorhanden).flatMap((e) => e.zeilen.map((z) => z.postenId)));

    const { eintraege, posten } = await leseEinkaufsliste(tx);
    const gehakt = eintraege.flatMap((e) => {
      const p = posten.get(e.schluessel);
      if (!e.haken || !p || woanders.has(p.id)) return [];
      return alle === true || e.haken.geschaeftId === null || e.haken.geschaeftId === geschaeftId ? [{ e, p, haken: e.haken }] : [];
    });
    const kennungen = new Map([...posten.values()].map((p) => [p.id, p.hakenKennung]));

    // Behalten, was von Hand dazukam und was noch genauso abgehakt ist.
    const behalten = (vorhanden?.zeilen ?? []).filter((z) => !z.posten || z.posten.erledigtAm !== null || (z.posten.abgehakt && z.postenKennung === z.posten.hakenKennung));
    const schonDrin = new Set(behalten.map((z) => z.postenId));
    const zeilen: ZeileEingabe[] = [
      ...behalten.map((z) => ({ text: z.text, gegenstandId: z.gegenstandId, menge: z.menge?.toFixed() ?? null, ort: leseOrt(exemplarOrt(z)), ablaufAm: z.ablaufAm, postenId: z.postenId })),
      ...gehakt.filter(({ p }) => !schonDrin.has(p.id)).map(({ e, p, haken }) => ({
        text: e.sorten.find((s) => s.id === haken.sorteId)?.name ?? e.name, gegenstandId: haken.sorteId, menge: haken.menge ?? e.soll, postenId: p.id, ablaufAm: null,
      })),
    ];
    const id = vorhanden?.id ?? (await tx.einkauf.create({ data: { geschaeftId, datum: heute() } })).id;
    await schreibeZeilen(tx, id, await pruefeZeilen(tx, zeilen), kennungen);
    if (vorhanden) await tx.einkauf.update({ where: { id }, data: { version: { increment: 1 } } });
    await auditEintrag(tx, akteur, vorhanden ? "aendern" : "anlegen", "Einkauf", id, { geschaeftId, zeilen: zeilen.length });
    return { id };
  });
}

async function gesperrterEinkauf(tx: Tx, id: string): Promise<Einkauf> {
  await sperreZeile(tx, "Einkauf", id);
  const einkauf = await tx.einkauf.findUnique({ where: { id } });
  if (!einkauf) throw new NichtGefundenFehler(FEHLT);
  return einkauf;
}

/** Schreibt Geschäft, Datum und Zeilen in den Entwurf und liefert die geprüften Zeilen. */
async function uebernimm(tx: Tx, einkauf: Einkauf, daten: z.output<typeof EINKAUF>): Promise<EinkaufZeile[]> {
  await pruefeGeschaeft(tx, daten.geschaeftId);
  const alt = await tx.einkaufszeile.findMany({ where: { einkaufId: einkauf.id, postenId: { not: null } } });
  const zeilen = await pruefeZeilen(tx, daten.zeilen);
  // Vor dem Schreiben: Schon der Verweis einer Zeile hielte den Gegenstand fest, und zwei Buchungen warteten aufeinander.
  for (const g of [...new Set(zeilen.flatMap((z) => z.gegenstand?.id ?? []))].sort()) {
    if (!(await sperreZeile(tx, "Gegenstand", g))) throw new RegelFehler("Ein Gegenstand wurde inzwischen gelöscht. Bitte die Seite neu laden.");
  }
  await schreibeZeilen(tx, einkauf.id, zeilen, new Map(alt.map((z) => [z.postenId!, z.postenKennung])));
  await tx.einkauf.update({ where: { id: einkauf.id }, data: { geschaeftId: daten.geschaeftId ?? null, datum: daten.datum ?? einkauf.datum } });
  return zeilen;
}

/** Speichert den Entwurf zwischen. */
export async function speichereEinkauf(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<{ version: number }> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(EINKAUF, eingabe);
  return transaktion(async (tx) => {
    await sperreOrte(tx, "benutzen");
    const einkauf = await gesperrterEinkauf(tx, id);
    if (einkauf.stand !== "ENTWURF") throw new RegelFehler("Dieser Einkauf ist schon eingebucht.");
    if (einkauf.version !== version) throw new KonfliktFehler();
    await uebernimm(tx, einkauf, daten);
    await auditEintrag(tx, akteur, "aendern", "Einkauf", id, { zeilen: daten.zeilen.length });
    return tx.einkauf.update({ where: { id }, data: { version: { increment: 1 } }, select: { version: true } });
  });
}

/** Verwirft einen Entwurf; die Haken auf der Liste bleiben. */
export async function verwirfEinkauf(akteur: Akteur, id: string): Promise<void> {
  verlangeSchreiben(akteur);
  await transaktion(async (tx) => {
    const einkauf = await gesperrterEinkauf(tx, id);
    if (einkauf.stand !== "ENTWURF") throw new RegelFehler("Dieser Einkauf ist schon eingebucht. Er lässt sich nur zurücknehmen.");
    await tx.einkauf.delete({ where: { id } });
    await auditEintrag(tx, akteur, "verwerfen", "Einkauf", id);
  });
}

/**
 * Bucht den Entwurf mit dem übergebenen Stand ein, alles oder nichts: Mengen landen in einem passenden Exemplar am Zielort, sonst
 * in einem neuen; zugehörige Posten sind danach erledigt. Ein zweiter Aufruf bucht nichts mehr und meldet denselben Erfolg.
 */
export async function bucheEinkauf(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<{ id: string; waren: number }> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(EINKAUF, eingabe);
  return transaktion(async (tx) => {
    await sperreOrte(tx, "benutzen");
    const einkauf = await gesperrterEinkauf(tx, id);
    if (einkauf.stand === "GEBUCHT") return { id, waren: await tx.einkaufszeile.count({ where: { einkaufId: id, versionNachher: { not: null } } }) };
    if (einkauf.stand !== "ENTWURF") throw new RegelFehler("Dieser Einkauf wurde schon zurückgenommen.");
    if (einkauf.version !== version) throw new KonfliktFehler();
    const zeilen = await uebernimm(tx, einkauf, daten);
    if (zeilen.length === 0) throw new RegelFehler("Es ist noch nichts zum Einbuchen da.");
    const fehler = zeilen.flatMap((z, i) => (z.problem ? [[`zeilen.${i}.${z.gegenstand ? "menge" : "gegenstandId"}`, z.problem]] : []));
    if (fehler.length > 0) throw new EingabeFehler(Object.fromEntries(fehler), "Bei einer Ware fehlt noch etwas.");

    const gespeichert = await tx.einkaufszeile.findMany({ where: { einkaufId: id }, orderBy: { reihenfolge: "asc" } });
    const waren = gespeichert.flatMap((z) => (z.gegenstandId && z.menge ? [{ ...z, gegenstandId: z.gegenstandId, menge: z.menge }] : []));
    const gegenstandIds = [...new Set(waren.map((w) => w.gegenstandId))].sort();
    // Nach Gegenstand geordnet, damit die Exemplare immer in derselben Reihenfolge gesperrt werden.
    for (const w of waren.toSorted((a, b) => (a.gegenstandId < b.gegenstandId ? -1 : a.gegenstandId > b.gegenstandId ? 1 : a.reihenfolge - b.reihenfolge))) {
      const ziel = { lagerortId: w.lagerortId, raumId: w.raumId, beiNutzerId: w.beiNutzerId };
      const vorhanden = await findePassendesExemplar(tx, w.gegenstandId, ziel, w.ablaufAm);
      const menge = (vorhanden?.menge.add(w.menge) ?? w.menge).toFixed();
      if (!istSpeicherbar(menge)) throw new RegelFehler(`„${w.text}“: Diese Menge ist zu groß.`);
      const exemplar = vorhanden
        ? await tx.exemplar.update({ where: { id: vorhanden.id }, data: { menge, ablaufAm: w.ablaufAm, version: { increment: 1 } } })
        : await tx.exemplar.create({ data: { gegenstandId: w.gegenstandId, menge, ablaufAm: w.ablaufAm, ...ziel } });
      await tx.einkaufszeile.update({
        where: { id: w.id },
        data: { exemplarId: exemplar.id, neuesExemplar: !vorhanden, mengeVorher: vorhanden?.menge ?? null, ablaufVorher: vorhanden?.ablaufAm ?? null, versionNachher: exemplar.version },
      });
      await auditEintrag(tx, akteur, "einkauf", "Exemplar", exemplar.id, { gegenstandId: w.gegenstandId, einkaufId: id, von: vorhanden?.menge.toFixed() ?? "0", nach: menge });
    }

    // Auch nicht Abgehaktes ist erledigt, wenn es gekauft wurde. Was jemand gerade in einem anderen Geschäft abgehakt hat, bleibt.
    const gruppen = (await tx.gegenstand.findMany({ where: { id: { in: gegenstandIds }, gruppeId: { not: null } }, select: { gruppeId: true } })).map((g) => g.gruppeId!);
    await erledigePosten(tx, id, {
      OR: [
        { id: { in: gespeichert.flatMap((z) => z.postenId ?? []) } },
        { abgehakt: false, OR: [{ gegenstandId: { in: gegenstandIds } }, { gruppeId: { in: gruppen } }] },
      ],
    });
    await tx.einkauf.update({ where: { id }, data: { stand: "GEBUCHT", gebuchtAm: new Date(), version: { increment: 1 } } });
    await raeumeHaken(tx);
    await auditEintrag(tx, akteur, "einbuchen", "Einkauf", id, { geschaeftId: daten.geschaeftId ?? null, waren: waren.length });
    return { id, waren: waren.length };
  }, 20_000);
}

/**
 * Macht das Einbuchen rückgängig: Mengen und Ablaufdaten stehen wieder wie vorher, neue Exemplare verschwinden, die Posten kommen
 * samt Haken zurück. Nur solange an keinem der Exemplare etwas geändert wurde, sonst geschieht nichts.
 */
export async function nimmEinkaufZurueck(akteur: Akteur, id: string): Promise<void> {
  verlangeSchreiben(akteur);
  await transaktion(async (tx) => {
    await sperreOrte(tx, "benutzen");
    const einkauf = await gesperrterEinkauf(tx, id);
    if (einkauf.stand === "ZURUECKGENOMMEN") return;
    if (einkauf.stand !== "GEBUCHT") throw new RegelFehler("Dieser Einkauf ist noch nicht eingebucht.");
    // Reihenfolge des Buchens: Kommt ein Exemplar zweimal vor, gilt der Stand vor der ersten und nach der letzten Zeile.
    const zeilen = await tx.einkaufszeile.findMany({ where: { einkaufId: id, versionNachher: { not: null } }, orderBy: [{ versionNachher: "asc" }, { reihenfolge: "asc" }] });
    for (const g of [...new Set(zeilen.flatMap((z) => z.gegenstandId ?? []))].sort()) await sperreZeile(tx, "Gegenstand", g);
    const jeExemplar = Map.groupBy(zeilen, (z) => z.exemplarId);
    for (const [exemplarId, teile] of [...jeExemplar].sort(([a], [b]) => ((a ?? "") < (b ?? "") ? -1 : 1))) {
      const [erste, letzte] = [teile[0], teile.at(-1)!];
      const geaendert = (warum: string) => new RegelFehler(`Der Einkauf lässt sich nicht mehr zurücknehmen: „${erste.text}“ ${warum}. Es wurde nichts geändert.`);
      if (!exemplarId || !(await sperreZeile(tx, "Exemplar", exemplarId))) throw geaendert("ist nicht mehr da");
      const exemplar = await tx.exemplar.findUniqueOrThrow({ where: { id: exemplarId }, include: { _count: { select: { anhaenge: true, verleihe: { where: { zurueckAm: null } } } } } });
      if (exemplar._count.verleihe > 0) throw geaendert("ist verliehen");
      if (exemplar.version !== letzte.versionNachher || exemplar._count.anhaenge > 0) throw geaendert("wurde seitdem verändert");
      if (erste.neuesExemplar) {
        await tx.exemplar.delete({ where: { id: exemplarId } });
      } else {
        const neu = await tx.exemplar.update({ where: { id: exemplarId }, data: { menge: erste.mengeVorher!, ablaufAm: erste.ablaufVorher, version: { increment: 1 } } });
        // Damit ist der Stand eines früheren Einkaufs wieder da; auch der lässt sich dann noch zurücknehmen.
        await tx.einkaufszeile.updateMany({ where: { exemplarId, einkaufId: { not: id }, versionNachher: erste.versionNachher! - 1 }, data: { versionNachher: neu.version } });
      }
      await auditEintrag(tx, akteur, "einkauf-zurueck", "Exemplar", exemplarId, { gegenstandId: exemplar.gegenstandId, einkaufId: id, von: exemplar.menge.toFixed(), nach: erste.mengeVorher?.toFixed() ?? "0" });
    }
    for (const p of await tx.einkaufsposten.findMany({ where: { einkaufId: id }, orderBy: { id: "asc" } })) {
      const inzwischenNeu = p.text === null && (await tx.einkaufsposten.findFirst({ where: { gruppeId: p.gruppeId, gegenstandId: p.gegenstandId, erledigtAm: null } }));
      if (!inzwischenNeu) await tx.einkaufsposten.update({ where: { id: p.id }, data: { erledigtAm: null, einkaufId: null, version: { increment: 1 } } });
    }
    await tx.einkauf.update({ where: { id }, data: { stand: "ZURUECKGENOMMEN", zurueckgenommenAm: new Date(), version: { increment: 1 } } });
    await raeumeHaken(tx);
    await auditEintrag(tx, akteur, "zuruecknehmen", "Einkauf", id, { zeilen: zeilen.length });
  }, 20_000);
}

/** Ein Einkauf mit seinen Zeilen. */
export async function ladeEinkauf(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const einkauf = await db.einkauf.findUnique({ where: { id }, include: { geschaeft: { select: { id: true, name: true } }, zeilen: { orderBy: { reihenfolge: "asc" } } } });
  if (!einkauf) throw new NichtGefundenFehler(FEHLT);
  const zeilen = await pruefeZeilen(
    db,
    einkauf.zeilen.map((z) => ({ text: z.text, gegenstandId: z.gegenstandId, menge: z.menge?.toFixed() ?? null, ort: leseOrt(exemplarOrt(z)), ablaufAm: z.ablaufAm, postenId: z.postenId })),
  );
  const anzeige = await leseOrtAnzeigen(db, einkauf.zeilen);
  // Zum Mitnehmen angeboten: in anderen Geschäften abgehakt und in keinem Entwurf
  const anderswo =
    einkauf.stand === "ENTWURF"
      ? await db.einkaufsposten.findMany({
          where: { erledigtAm: null, abgehakt: true, zeilen: { none: { einkauf: { stand: "ENTWURF" } } }, AND: [{ hakenGeschaeftId: { not: null } }, { hakenGeschaeftId: { not: einkauf.geschaeftId ?? undefined } }] },
          select: { hakenGeschaeft: { select: { name: true } } },
        })
      : [];
  return {
    id: einkauf.id,
    version: einkauf.version,
    stand: einkauf.stand,
    geschaeft: einkauf.geschaeft as GeschaeftName | null,
    datum: alsTag(einkauf.datum),
    /** Namen der Geschäfte, je abgehaktem Posten einer */
    anderswoAbgehakt: anderswo.flatMap((p) => p.hakenGeschaeft?.name ?? []),
    zeilen: zeilen.map((z, i): EinkaufZeile & { ortAnzeige: OrtAnzeige } => ({ ...z, ortAnzeige: anzeige(exemplarOrt(einkauf.zeilen[i])) })),
  };
}

export type EinkaufDetail = Awaited<ReturnType<typeof ladeEinkauf>>;

export interface EinkaufKurz {
  id: string;
  geschaeft: GeschaeftName | null;
  datum: string;
  zurueckgenommen: boolean;
  waren: { text: string; menge: string | null; einheit: EinheitName | null }[];
}

/** Eingebuchte und zurückgenommene Einkäufe, die neuesten zuerst. */
export async function listeEinkaeufe(akteur: Akteur, seite?: unknown, jeSeite = SEITE): Promise<Seite<EinkaufKurz>> {
  verlangeLesen(akteur);
  const where = { stand: { not: "ENTWURF" as const } };
  const gesamt = await db.einkauf.count({ where });
  const anzahl = Math.min(Math.max(Number.isInteger(jeSeite) ? jeSeite : SEITE, 1), SEITE);
  const nr = Math.min(seitenzahl(seite), Math.max(1, Math.ceil(gesamt / anzahl)));
  const einkaeufe = await db.einkauf.findMany({
    where,
    orderBy: [{ datum: "desc" }, { gebuchtAm: "desc" }, { id: "desc" }],
    skip: (nr - 1) * anzahl,
    take: anzahl,
    include: {
      geschaeft: { select: { id: true, name: true } },
      zeilen: { orderBy: { reihenfolge: "asc" }, select: { text: true, menge: true, gegenstand: { select: { name: true, einheit: { select: { name: true, mehrzahl: true } } } } } },
    },
  });
  return {
    gesamt,
    seite: nr,
    jeSeite: anzahl,
    eintraege: einkaeufe.map((e) => ({
      id: e.id,
      geschaeft: e.geschaeft,
      datum: alsTag(e.datum),
      zurueckgenommen: e.stand === "ZURUECKGENOMMEN",
      waren: e.zeilen.map((z) => ({ text: z.gegenstand?.name ?? z.text, menge: z.menge?.toFixed() ?? null, einheit: z.gegenstand?.einheit ?? null })),
    })),
  };
}
