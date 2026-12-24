// Weg zurück nach der Anmeldung. Das Ziel steht in der Adresse und ist damit fremde Eingabe: Es führt nur innerhalb der App weiter.

const BASIS = "http://app.invalid";

/** Kopfzeile, in der src/proxy.ts den Seiten ihre eigene Adresse mitgibt. */
export const PFAD_KOPF = "x-inventar-pfad";

/** Pfad innerhalb der App, sonst „/“. Der Browser entfernt Steuerzeichen und löst „/.//“ auf, darum zählt erst das Ergebnis. */
export function sicheresZiel(ziel: unknown): string {
  if (typeof ziel !== "string" || !ziel.startsWith("/") || ziel.length > 2000 || !URL.canParse(ziel, BASIS)) return "/";
  const { origin, pathname, search } = new URL(ziel, BASIS);
  if (origin !== BASIS || pathname.startsWith("//") || pathname === "/api" || pathname.startsWith("/api/")) return "/";
  return pathname + search;
}

/** Adresse der Anmeldeseite, die danach zu `ziel` zurückführt. */
export function anmeldeAdresse(ziel: string | null, angaben: Record<string, string> = {}): string {
  const zurueck = sicheresZiel(ziel);
  const parameter = new URLSearchParams({ ...angaben, ...(zurueck === "/" ? {} : { returnTo: zurueck }) }).toString();
  return parameter ? `/login?${parameter}` : "/login";
}
