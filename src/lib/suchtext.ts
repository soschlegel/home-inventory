// Großzügiges Vergleichen bei der Suche: ohne Groß/Klein und Akzente, Umlaute passen als „ae“ und als „a“. Dieselben
// Umformungen macht src/server/dienste/intern/suche.ts in SQL; ein Datenbank-Test vergleicht beide.

const AKZENTE = "áàâãåéèêëíìîïóòôõúùûçñ";
const OHNE_AKZENT = "aaaaaeeeeiiiioooouuucn";
export const ERSETZUNGEN = { akzente: AKZENTE, ohneAkzent: OHNE_AKZENT };

function klein(text: string): string {
  return [...text.normalize("NFC").toLowerCase()].map((z) => OHNE_AKZENT[AKZENTE.indexOf(z)] ?? z).join("");
}

/** „Säge“ → „saege“ */
export function mitUmlautPaar(text: string): string {
  return klein(text).replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue").replaceAll("ß", "ss");
}

/** „Säge“ → „sage“ */
export function ohneUmlaut(text: string): string {
  return klein(text).replaceAll("ä", "a").replaceAll("ö", "o").replaceAll("ü", "u").replaceAll("ß", "ss");
}

/** Wörter einer Eingabe; der Pfeil aus einem kopierten Ortspfad zählt nicht. Höchstens 12, damit die Abfrage klein bleibt. */
export function suchWoerter(eingabe: string): string[] {
  return eingabe.normalize("NFC").replaceAll("\0", "").split(/[\s›]+/).filter(Boolean).slice(0, 12);
}

/** true, wenn jedes Wort irgendwo im Text vorkommt. */
export function passt(text: string, woerter: string[]): boolean {
  const paar = mitUmlautPaar(text);
  const ohne = ohneUmlaut(text);
  return woerter.every((w) => paar.includes(mitUmlautPaar(w)) || ohne.includes(ohneUmlaut(w)));
}

/** Reihenfolge der Treffer: ganze Wörter vor Wortanfängen vor Teilen; bei Gleichstand zählt, ob der Text so beginnt. */
export function rang(text: string, woerter: string[]): number {
  const je = [mitUmlautPaar, ohneUmlaut].map((form) => {
    const teile = form(text).split(/[\s›]+/);
    const summe = woerter.reduce((s, w) => s + (teile.includes(form(w)) ? 4 : teile.some((t) => t.startsWith(form(w))) ? 2 : 0), 0);
    return summe + (form(text).startsWith(form(woerter.join(" "))) ? 1 : 0);
  });
  return Math.max(...je);
}
