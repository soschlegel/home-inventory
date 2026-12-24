// Mengen: höchstens drei Nachkommastellen, nie als Gleitkommazahl. Zwischen Server und Browser wandern sie als Text mit
// Punkt („2.5“); gerechnet wird in ganzen Tausendsteln. Server und Browser nutzen dieselben Funktionen.

/** Größte Menge der Datenbank: Decimal(12,3). */
const GROESSTE = BigInt("999999999999");

const TAUSEND = BigInt(1000);
const NULL = BigInt(0);

/** Liest eine Eingabe mit Komma oder Punkt als Dezimaltrenner; null, wenn sie keine Menge ab 0 ist. */
export function leseMenge(eingabe: string): string | null {
  const treffer = /^(\d{1,9})(?:[.,](\d{0,3}))?$/.exec(eingabe.trim());
  return treffer ? ausTausendsteln(BigInt(treffer[1]) * TAUSEND + BigInt((treffer[2] ?? "").padEnd(3, "0"))) : null;
}

/** Menge (auch negativ, für Änderungen) als ganze Tausendstel. */
export function inTausendsteln(menge: string): bigint {
  const treffer = /^(-?)(\d+)(?:\.(\d{1,3})0*)?$/.exec(menge);
  if (!treffer) throw new Error(`Keine Menge: ${menge}`);
  const betrag = BigInt(treffer[2]) * TAUSEND + BigInt((treffer[3] ?? "").padEnd(3, "0"));
  return treffer[1] ? -betrag : betrag;
}

/** Tausendstel als Text ohne überflüssige Nullen. */
export function ausTausendsteln(tausendstel: bigint): string {
  const betrag = tausendstel < NULL ? -tausendstel : tausendstel;
  const nach = (betrag % TAUSEND).toString().padStart(3, "0").replace(/0+$/, "");
  return `${tausendstel < NULL ? "-" : ""}${betrag / TAUSEND}${nach && `.${nach}`}`;
}

export function addiere(a: string, b: string): string {
  return ausTausendsteln(inTausendsteln(a) + inTausendsteln(b));
}

export function subtrahiere(a: string, b: string): string {
  return ausTausendsteln(inTausendsteln(a) - inTausendsteln(b));
}

/** Kleiner, gleich oder größer null, wie bei `sort`. */
export function vergleiche(a: string, b: string): number {
  const d = inTausendsteln(a) - inTausendsteln(b);
  return d < NULL ? -1 : d > NULL ? 1 : 0;
}

/** true, wenn die Datenbank die Menge speichern kann. */
export function istSpeicherbar(menge: string): boolean {
  const t = inTausendsteln(menge);
  return t >= NULL && t <= GROESSTE;
}

/** Zahl für Eingabefelder: „2,5“. */
export function mengeFuerEingabe(menge: string): string {
  return ausTausendsteln(inTausendsteln(menge)).replace(".", ",");
}

/** Zahl für die Anzeige: „2,5“, ab fünf Stellen mit schmalem Leerzeichen („12 500“); ein Punkt wäre als Komma lesbar. */
export function zeigeZahl(menge: string): string {
  const [vor, nach] = ausTausendsteln(inTausendsteln(menge)).split(".");
  const gruppiert = vor.length > 4 ? vor.replace(/\B(?=(\d{3})+$)/g, "\u202f") : vor;
  return nach ? `${gruppiert},${nach}` : gruppiert;
}

export interface EinheitName {
  name: string;
  mehrzahl: string | null;
}

/** Name der Einheit passend zur Menge: „Dose“ bei 1, sonst „Dosen“. */
export function einheitZu(menge: string, einheit: EinheitName): string {
  return inTausendsteln(menge) === TAUSEND ? einheit.name : (einheit.mehrzahl ?? einheit.name);
}

/** „3 Dosen“, „2,5 kg“ */
export function zeigeMenge(menge: string, einheit: EinheitName | null): string {
  return einheit ? `${zeigeZahl(menge)}\u00a0${einheitZu(menge, einheit)}` : zeigeZahl(menge);
}
