/**
 * Gemeinsame Klassen für Eingabefeld, Auswahl und Textbereich. Schrift am Handy 16 px, sonst vergrößert Safari auf dem
 * iPhone die Seite beim Antippen.
 */
export const FELD_KLASSEN =
  "w-full rounded-lg border border-feldrand bg-flaeche px-3 text-base text-text transition-colors lg:text-sm " +
  "placeholder:text-gedaempft hover:border-text/60 focus-visible:border-akzent focus-visible:outline-none " +
  "focus-visible:ring-3 focus-visible:ring-akzent/25 disabled:cursor-not-allowed disabled:opacity-60 " +
  "aria-invalid:border-fehler aria-invalid:focus-visible:ring-fehler/25";

/** Höhe einzeiliger Felder: 44 px zum Berühren, mit der Maus ab 1024 px etwas dichter. */
export const FELD_HOEHE = "h-11 lg:pointer-fine:h-10";
