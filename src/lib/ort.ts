// Orte in Formularen und im Browserspeicher: ein Schlüssel „raum:<id>“, „lagerort:<id>“ oder „person:<id>“; der leere
// Text heißt „kein Ort“. In der Adresszeile stehen sie englisch (`ortParameter`).

export const ORT_ARTEN = ["raum", "lagerort", "person"] as const;
export type OrtArt = (typeof ORT_ARTEN)[number];

export interface OrtZiel {
  art: OrtArt;
  id: string;
}

export function ortSchluessel(art: OrtArt, id: string): string {
  return `${art}:${id}`;
}

/** Liest einen Schlüssel; null, wenn er keiner ist (auch bei „“). */
export function leseOrt(schluessel: string): OrtZiel | null {
  const trenner = schluessel.indexOf(":");
  const art = ORT_ARTEN.find((a) => a === schluessel.slice(0, trenner));
  const id = schluessel.slice(trenner + 1);
  return art && id ? { art, id } : null;
}

/** Seite eines Orts; für Personen und „kein Ort“ die gefilterte Liste. */
export function ortAdresse(schluessel: string): string {
  const ort = leseOrt(schluessel);
  if (ort?.art === "raum") return `/rooms/${encodeURIComponent(ort.id)}`;
  if (ort?.art === "lagerort") return `/locations/${encodeURIComponent(ort.id)}`;
  return `/items?location=${encodeURIComponent(ortParameter(schluessel))}`;
}

const IN_ADRESSE: Record<OrtArt, string> = { raum: "room", lagerort: "location", person: "person" };

/** Schlüssel als Wert in der Adresse: „room:<id>“, „location:<id>“, „person:<id>“ oder „none“. */
export function ortParameter(schluessel: string): string {
  const ort = leseOrt(schluessel);
  return ort ? `${IN_ADRESSE[ort.art]}:${ort.id}` : "none";
}

/** Schlüssel zu einem Wert aus der Adresse („“ bei „none“); null, wenn er keiner ist. */
export function leseOrtParameter(wert: string): string | null {
  if (wert === "none") return "";
  const trenner = wert.indexOf(":");
  const art = ORT_ARTEN.find((a) => IN_ADRESSE[a] === wert.slice(0, trenner));
  const id = wert.slice(trenner + 1);
  return art && id ? ortSchluessel(art, id) : null;
}

/** Ein Raum oder Lagerort im Baum. Die Liste steht in Baumreihenfolge: Unterorte folgen direkt auf ihren Elternort. */
export interface OrtEintrag {
  schluessel: string;
  art: "raum" | "lagerort";
  id: string;
  name: string;
  /** Namen vom Raum bis zu diesem Ort; bei mehreren Standorten beginnt er mit dem Standort. */
  pfad: string[];
  /** 0 = Raum */
  tiefe: number;
  /** Schlüssel des Elternorts, bei Räumen null */
  eltern: string | null;
  standortId: string;
  symbol: string | null;
  farbe: string | null;
  artName: string | null;
  /** Verschiedene vorhandene Gegenstände direkt hier und samt Unterorten */
  direkt: number;
  gesamt: number;
}

export interface Person {
  id: string;
  name: string;
}

/** Wo etwas liegt, zum Anzeigen. */
export interface OrtAnzeige {
  /** „“ = kein Ort */
  schluessel: string;
  pfad: string[];
  symbol: string | null;
  farbe: string | null;
}

export const KEIN_ORT: OrtAnzeige = { schluessel: "", pfad: ["Kein Ort"], symbol: null, farbe: null };

export function personOrt(person: Person): OrtAnzeige {
  return { schluessel: ortSchluessel("person", person.id), pfad: [`bei ${person.name}`], symbol: "person", farbe: null };
}

/** Schlüssel des Orts und aller Orte darin. `orte` in Baumreihenfolge. */
export function unterbaum(orte: OrtEintrag[], schluessel: string): Set<string> {
  const drin = new Set([schluessel]);
  for (const o of orte) if (o.eltern && drin.has(o.eltern)) drin.add(o.schluessel);
  return drin;
}

/** Was bei der Auswahl eines Orts zur Verfügung steht. */
export interface OrtDaten {
  orte: OrtEintrag[];
  personen: Person[];
  standorte: { id: string; name: string }[];
  arten: { id: string; name: string; symbol: string | null; farbe: string | null }[];
}

export function findeOrt(daten: OrtDaten, schluessel: string): OrtAnzeige | null {
  if (!schluessel) return KEIN_ORT;
  const person = daten.personen.find((p) => ortSchluessel("person", p.id) === schluessel);
  return person ? personOrt(person) : (daten.orte.find((o) => o.schluessel === schluessel) ?? null);
}
