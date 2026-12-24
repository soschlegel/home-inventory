"use client";

// Zuletzt benutzte Orte dieses Browsers: die Schlüssel aus ort.ts, der neueste zuerst.

import { leseOrt } from "./ort";
import { leseListe, merkeZuletzt, mitNeuestem, useZuletzt } from "./zuletzt";

const SPEICHER = "letzte-orte";
const istOrt = (schluessel: string) => leseOrt(schluessel) !== null;

export { mitNeuestem };

export const leseLetzteOrte = (gespeichert: string | null) => leseListe(gespeichert, istOrt);

/** Nach dem Erfassen, Umlagern oder Anlegen aufrufen; „kein Ort“ zählt nicht. */
export const merkeOrt = (schluessel: string) => merkeZuletzt(SPEICHER, schluessel);

/** Zuletzt benutzte Orte, die es noch gibt; auf dem Server und beim ersten Zeichnen leer. */
export function useLetzteOrte(gibtEs: (schluessel: string) => boolean): string[] {
  return useZuletzt(SPEICHER).filter((s) => istOrt(s) && gibtEs(s));
}
