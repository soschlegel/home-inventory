// Breite je Seite an einer Stelle. Der Rahmen liest hier die Stufe der offenen Adresse; keine Seite setzt ihre Breite selbst.
// Maße und Rasterklassen stehen in src/app/globals.css. Neue Seite: hier eintragen, der Test verlangt es.

/**
 * - `standard`: lesbare Breite für Fließtext, Formulare, Einstellungen
 * - `breit`: ganzes Fenster, der Rand wächst mit (Übersichten, Listen, Detailseiten)
 * - `voll`: ganzes Fenster, rechts nur der kleinste Rand (Pläne, Bäume)
 */
export type Seitenbreite = "standard" | "breit" | "voll";

/** Stufe je Seite; Schlüssel ist der Ordner unter `src/app/(app)`, z. B. „/locations/[id]“. */
export const SEITENBREITEN: Record<string, Seitenbreite> = {
  "/": "breit",
  "/components": "breit",
  "/shopping": "breit",
  "/shopping/[id]": "standard",
  "/shopping/history": "breit",
  "/settings": "standard",
  "/settings/lists": "breit",
  "/settings/access": "standard",
  "/items": "breit",
  "/items/[id]": "breit",
  "/items/[id]/edit": "standard",
  "/new": "standard",
  "/locations": "breit",
  "/locations/[id]": "breit",
  "/rooms/[id]": "breit",
};

const teile = (pfad: string) => pfad.split("/").filter(Boolean);
// Feste Ordnernamen gehen vor Platzhaltern: Muster mit weniger „[…]“ zuerst.
const platzhalter = (pfad: string) => pfad.split("[").length;
const MUSTER = Object.entries(SEITENBREITEN)
  .sort(([a], [b]) => platzhalter(a) - platzhalter(b))
  .map(([pfad, breite]) => ({ teile: teile(pfad), breite }));

/** Stufe einer Adresse; ohne Eintrag (praktisch nur „Nicht gefunden“) `standard`. */
export function seitenbreite(pfad: string): Seitenbreite {
  const gesucht = teile(pfad);
  const passt = (m: string[]) => m.length === gesucht.length && m.every((t, i) => t.startsWith("[") || t === gesucht[i]);
  return MUSTER.find((m) => passt(m.teile))?.breite ?? "standard";
}

/** Klassen je Stufe (globals.css), ausgeschrieben, damit die Suche nach dem Klassennamen beide Stellen findet. */
export const SEITEN_KLASSE: Record<Seitenbreite, string> = {
  standard: "seite seite-standard",
  breit: "seite seite-breit",
  voll: "seite seite-voll",
};
