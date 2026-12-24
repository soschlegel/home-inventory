// Einkaufsliste: Typen und die Sicht je Geschäft. Der Server liefert immer die ganze Liste, gefiltert wird im Browser; so geht der
// Wechsel zwischen den Geschäften auch ohne Netz.

import type { EinheitName } from "./menge";

export type PostenArt = "gruppe" | "gegenstand" | "frei";

export interface Sorte {
  id: string;
  name: string;
  einheit: EinheitName;
  /** Ids der Geschäfte, bei denen es sie gibt */
  geschaefte: string[];
}

export interface Haken {
  /** gewählter Gegenstand; null bei freien Einträgen und bei Gruppen ohne Gegenstände */
  sorteId: string | null;
  menge: string | null;
  /** Geschäft, in dessen Sicht abgehakt wurde */
  geschaeftId: string | null;
}

export interface ListenEintrag {
  /** „gruppe:<id>“, „gegenstand:<id>“ oder „frei:<id>“ */
  schluessel: string;
  art: PostenArt;
  id: string;
  name: string;
  einheit: EinheitName | null;
  /** zu kaufende Menge; null bei freien Einträgen ohne Menge */
  soll: string | null;
  /** nur mit Mindestbestand */
  bedarf: { bestand: string; mindestbestand: string } | null;
  vonHand: boolean;
  /** von Hand festgelegtes Geschäft; geht den Geschäften der Sorten vor */
  geschaeftId: string | null;
  /** zuletzt gekaufte zuerst; bei einem Gegenstand er selbst, bei freien Einträgen leer */
  sorten: Sorte[];
  haken: Haken | null;
}

export interface GeschaeftName {
  id: string;
  name: string;
}

export interface Einkaufsliste {
  /** Zeit des Servers, zum Abgleich der Uhr im Browser */
  jetzt: string;
  eintraege: ListenEintrag[];
  geschaefte: GeschaeftName[];
  /** angefangene Einkäufe */
  entwuerfe: { id: string; geschaeft: GeschaeftName | null; waren: number }[];
}

export function postenSchluessel(art: PostenArt, id: string): string {
  return `${art}:${id}`;
}

export function lesePosten(schluessel: string): { art: PostenArt; id: string } | null {
  const treffer = /^(gruppe|gegenstand|frei):(.+)$/.exec(schluessel);
  return treffer ? { art: treffer[1] as PostenArt, id: treffer[2] } : null;
}

/** Geschäfte, bei denen es den Eintrag gibt. */
export function geschaefteVon(e: ListenEintrag): string[] {
  return e.geschaeftId ? [e.geschaeftId] : [...new Set(e.sorten.flatMap((s) => s.geschaefte))];
}

/** Sorten, die in einem Geschäft infrage kommen; ohne Geschäft und bei von Hand festgelegtem Geschäft alle. */
export function sortenBei(e: ListenEintrag, geschaeftId: string | null): Sorte[] {
  const dort = geschaeftId ? e.sorten.filter((s) => s.geschaefte.includes(geschaeftId)) : e.sorten;
  return dort.length > 0 ? dort : e.sorten;
}

export type AbschnittArt = "hier" | "auch" | "frei" | "ohne" | "erledigt";

export interface SichtEintrag {
  eintrag: ListenEintrag;
  sorten: Sorte[];
  /** Ids weiterer Geschäfte; in der Sicht „Alles“ alle */
  auchBei: string[];
}

export interface Sicht {
  abschnitte: Record<AbschnittArt, SichtEintrag[]>;
  offen: number;
  /** offene Einträge, die es nur in anderen Geschäften gibt */
  woanders: number;
}

/**
 * Teilt die Liste für ein Geschäft auf (null = alles): nur hier, auch bei anderen, freie Einträge, ohne Geschäft, abgehakt. Was es
 * nur woanders gibt, wird gezählt statt gezeigt. `gehakt` bestimmt, was unten steht; ohne Angabe jeder Eintrag mit Haken.
 */
export function sichtFuer(eintraege: ListenEintrag[], geschaeftId: string | null, gehakt: (e: ListenEintrag) => boolean = (e) => e.haken !== null): Sicht {
  const abschnitte: Sicht["abschnitte"] = { hier: [], auch: [], frei: [], ohne: [], erledigt: [] };
  const freiOhneGeschaeft: SichtEintrag[] = [];
  let woanders = 0;
  for (const eintrag of eintraege) {
    const bei = geschaefteVon(eintrag);
    const s: SichtEintrag = { eintrag, sorten: sortenBei(eintrag, geschaeftId), auchBei: bei.filter((g) => g !== geschaeftId) };
    const hier = geschaeftId === null || bei.length === 0 || bei.includes(geschaeftId);
    if (gehakt(eintrag)) {
      if (hier || eintrag.haken?.geschaeftId === geschaeftId) abschnitte.erledigt.push(s);
    } else if (!hier) woanders++;
    else if (eintrag.art === "frei") (bei.length > 0 ? abschnitte.frei : freiOhneGeschaeft).push(s);
    else if (bei.length === 0) abschnitte.ohne.push(s);
    else if (geschaeftId !== null && bei.length > 1) abschnitte.auch.push(s);
    else abschnitte.hier.push(s);
  }
  abschnitte.frei.push(...freiOhneGeschaeft);
  const { hier, auch, frei, ohne } = abschnitte;
  return { abschnitte, offen: hier.length + auch.length + frei.length + ohne.length, woanders };
}

/** Was beim Abhaken in einem Geschäft vorbelegt ist: die zuletzt gekaufte dortige Sorte und die fehlende Menge. */
export function neuerHaken(e: ListenEintrag, geschaeftId: string | null, sorteId?: string): Haken {
  return { sorteId: sorteId ?? sortenBei(e, geschaeftId)[0]?.id ?? null, menge: e.soll ?? (e.art === "frei" ? null : "1"), geschaeftId };
}

// ---------------------------------------------------------------------------
// Änderungen, die der Browser (auch später) nachsendet
// ---------------------------------------------------------------------------

interface AenderungBasis {
  /** „<Gerät>.<Zeit im Gerät>“: erkennt Doppelsendungen und die Reihenfolge innerhalb eines Geräts */
  kennung: string;
  /** Millisekunden, nach der Uhr des Servers berichtigt */
  stempel: number;
}
export interface HakenAenderung extends AenderungBasis {
  art: "haken";
  schluessel: string;
  /** null = Haken aufgehoben */
  haken: Haken | null;
}
export interface FreierEintrag extends AenderungBasis {
  art: "frei";
  /** vom Browser vergeben, damit ein zweites Senden keinen zweiten Eintrag anlegt */
  id: string;
  text: string;
  geschaeftId: string | null;
}
export type Aenderung = HakenAenderung | FreierEintrag;

export interface SendeErgebnis {
  liste: Einkaufsliste;
  /** nicht übernommene Änderungen mit dem Grund */
  verworfen: { kennung: string; name: string; grund: string }[];
}

const zerlege = (kennung: string) => {
  const punkt = kennung.lastIndexOf(".");
  return { geraet: kennung.slice(0, punkt), um: Number(kennung.slice(punkt + 1)) };
};

/**
 * Ob eine (vielleicht verspätete) Änderung gegenüber dem gespeicherten Stand gilt. Innerhalb eines Geräts zählt dessen eigene
 * Uhr, zwischen Geräten der berichtigte Stempel.
 */
export function ordneEin(neu: AenderungBasis, alt: { kennung: string | null; stand: Date | null }): "gilt" | "doppelt" | "veraltet" {
  if (alt.kennung === neu.kennung) return "doppelt";
  if (alt.kennung && zerlege(alt.kennung).geraet === zerlege(neu.kennung).geraet) return zerlege(neu.kennung).um > zerlege(alt.kennung).um ? "gilt" : "veraltet";
  return alt.stand && neu.stempel < alt.stand.getTime() ? "veraltet" : "gilt";
}

/** Legt noch nicht gesendete Änderungen über die Liste vom Server, damit sie sofort und ohne Netz zu sehen sind. */
export function legeAuf(liste: ListenEintrag[], offen: Aenderung[]): ListenEintrag[] {
  if (offen.length === 0) return liste;
  let neu = liste;
  for (const a of offen) {
    if (a.art === "haken") neu = neu.map((e) => (e.schluessel === a.schluessel ? { ...e, haken: a.haken } : e));
    else if (!neu.some((e) => e.art === "frei" && e.id === a.id)) {
      const eintrag: ListenEintrag = { schluessel: postenSchluessel("frei", a.id), art: "frei", id: a.id, name: a.text, einheit: null, soll: null, bedarf: null, vonHand: true, geschaeftId: a.geschaeftId, sorten: [], haken: null };
      neu = [...neu, eintrag].sort((x, y) => x.name.localeCompare(y.name, "de"));
    }
  }
  return neu;
}

/** Nimmt eine Änderung auf; ein neuer Haken ersetzt den noch nicht gesendeten desselben Postens. */
export function reiheEin(offen: Aenderung[], neu: Aenderung): Aenderung[] {
  return [...offen.filter((a) => a.kennung !== neu.kennung && !(a.art === "haken" && neu.art === "haken" && a.schluessel === neu.schluessel)), neu];
}
