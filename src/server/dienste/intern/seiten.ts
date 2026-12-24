/** Einträge je Seite in allen Listen */
export const SEITE = 50;

export interface Seite<T> {
  eintraege: T[];
  /** Zahl aller Einträge über alle Seiten */
  gesamt: number;
  /** ab 1 */
  seite: number;
  jeSeite: number;
}

/** Seitenzahl aus einer Adresse; Unsinn wird zu Seite 1. */
export function seitenzahl(wert: unknown): number {
  const n = Number(wert);
  return Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : 1;
}
