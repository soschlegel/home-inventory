// Feste Werte in der Adresszeile: dort englisch, im Code deutsch. Alle Übersetzungen stehen hier (Orte: src/lib/ort.ts).

/** `/items?notice=…` */
export const HINWEIS_WERTE = { expiring: "ablauf", restock: "nachkaufen", lent: "verliehen" } as const;
/** `/items?sort=…` */
export const SORTIER_WERTE = { name: "name", newest: "neu", expiry: "ablauf" } as const;
/** `/rooms/[id]?content=…` und `/locations/[id]?content=…` */
export const INHALT_WERTE = { here: "hier", all: "alles" } as const;

/** Bedeutung eines Werts aus der Adresse; Unbekanntes ist `undefined`. */
export function ausAdresse<T extends string>(werte: Record<string, T>, roh: unknown): T | undefined {
  return typeof roh === "string" && Object.hasOwn(werte, roh) ? werte[roh] : undefined;
}
