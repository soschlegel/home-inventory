// E-Mail-Adressen vergleichen und lesen. Rein.

import { z } from "zod";

/**
 * Leerzeichen am Rand weg, A–Z klein. Bewusst nur A–Z: `toLowerCase` macht aus fremden Zeichen teils lateinische (Kelvin-Zeichen → k)
 * und damit aus zwei Adressen eine. Punkte und Pluszeichen bleiben, auch bei Gmail.
 */
export function normalisiereAdresse(adresse: string): string {
  return adresse.trim().replace(/[A-Z]+/g, (z) => z.toLowerCase());
}

const format = z.email().max(254);

/** Normalisierte Adresse oder null, wenn es keine ist (nur ASCII). */
export function leseAdresse(wert: unknown): string | null {
  if (typeof wert !== "string") return null;
  const adresse = normalisiereAdresse(wert);
  return format.safeParse(adresse).success ? adresse : null;
}

/** Adresse aus den Angaben des Anbieters, sonst null. Es zählt nur, was er ausdrücklich als bestätigt meldet. */
export function bestaetigteAdresse(profil: { email?: unknown; email_verified?: unknown }): string | null {
  return profil.email_verified === true ? leseAdresse(profil.email) : null;
}
