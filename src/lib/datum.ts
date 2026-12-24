// Kalendertage als Text „JJJJ-MM-TT“. „Heute“ ist der Tag in Europe/Berlin, gleich wo Server und Browser laufen.

const TAG_MS = 86_400_000;
const BERLIN = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });

export function heuteInBerlin(jetzt: Date = new Date()): string {
  return BERLIN.format(jetzt);
}

/** Kalendertag als Date um 0 Uhr UTC, wie Prisma `@db.Date` liest und schreibt; null, wenn es den Tag nicht gibt. */
export function alsDatum(tag: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tag)) return null;
  const datum = new Date(`${tag}T00:00:00Z`);
  return !Number.isNaN(datum.getTime()) && alsTag(datum) === tag ? datum : null;
}

/** Kalendertag eines `@db.Date`-Werts. */
export function alsTag(datum: Date): string {
  return datum.toISOString().slice(0, 10);
}

/** „24.12.2026“ */
export function zeigeTag(tag: string): string {
  const [j, m, t] = tag.split("-");
  return `${t}.${m}.${j}`;
}

const ZEITPUNKT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });

/** „24.12.2026, 14:03“ */
export function zeigeZeitpunkt(zeitpunkt: Date): string {
  return ZEITPUNKT.format(zeitpunkt);
}

/** Tage von `heute` bis `tag`; negativ, wenn der Tag vorbei ist. */
export function tageBis(tag: string, heute: string): number {
  return Math.round((Date.parse(`${tag}T00:00:00Z`) - Date.parse(`${heute}T00:00:00Z`)) / TAG_MS);
}

/** Vorwarnzeit in Tagen, wenn am Gegenstand keine steht. */
export const VORWARN_TAGE = 30;

export type AblaufStand = "abgelaufen" | "bald";

/** Wie es um ein Ablaufdatum steht; null, solange die Vorwarnzeit nicht begonnen hat. Am letzten Tag läuft es noch ab. */
export function ablaufStand(ablaufAm: string, vorwarnTage: number | null, heute: string): AblaufStand | null {
  const tage = tageBis(ablaufAm, heute);
  if (tage < 0) return "abgelaufen";
  return tage <= (vorwarnTage ?? VORWARN_TAGE) ? "bald" : null;
}

/** „läuft heute ab“, „läuft in 5 Tagen ab“, „seit 3 Tagen abgelaufen“; weiter weg mit Datum. */
export function zeigeAblauf(ablaufAm: string, heute: string): string {
  const tage = tageBis(ablaufAm, heute);
  if (tage === 0) return "läuft heute ab";
  if (tage === 1) return "läuft morgen ab";
  if (tage === -1) return "seit gestern abgelaufen";
  if (tage < -60) return `abgelaufen am ${zeigeTag(ablaufAm)}`;
  if (tage < 0) return `seit ${-tage} Tagen abgelaufen`;
  return tage <= 60 ? `läuft in ${tage} Tagen ab` : `läuft am ${zeigeTag(ablaufAm)} ab`;
}
