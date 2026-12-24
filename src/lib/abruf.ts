"use client";

import { useEffect, useState } from "react";

const VERZOEGERUNG_MS = 150;

export interface Abruf<T> {
  /** Ergebnis zu `zu`; bleibt stehen, bis ein neueres da ist */
  ergebnis: T | null;
  /** Eingabe, zu der `ergebnis` gehört */
  zu: string;
  laedt: boolean;
  fehler: string | null;
}

/**
 * Fragt beim Tippen die eigene Oberfläche ab (/api/internal/…): wartet eine Tipppause ab und bricht überholte Abrufe ab, sodass nie
 * eine alte Antwort eine neuere ersetzt. Eine leere Eingabe fragt nichts ab.
 */
export function useAbruf<T>(adresse: string, eingabe: string): Abruf<T> {
  const [stand, setStand] = useState<{ ergebnis: T | null; zu: string; fehler: string | null; fertig: string }>({ ergebnis: null, zu: "", fehler: null, fertig: "" });
  const text = eingabe.trim();

  useEffect(() => {
    if (!text) return;
    const abbruch = new AbortController();
    const uhr = window.setTimeout(async () => {
      try {
        const antwort = await fetch(`${adresse}?q=${encodeURIComponent(text)}`, { signal: abbruch.signal });
        if (antwort.status === 401) {
          // Die Seite selbst führt dann zur Anmeldung.
          window.location.reload();
          return;
        }
        if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
        const ergebnis = (await antwort.json()) as T;
        if (!abbruch.signal.aborted) setStand({ ergebnis, zu: text, fehler: null, fertig: text });
      } catch {
        if (!abbruch.signal.aborted) setStand((alt) => ({ ...alt, fehler: "Die Suche antwortet gerade nicht. Bitte erneut versuchen.", fertig: text }));
      }
    }, VERZOEGERUNG_MS);
    return () => {
      window.clearTimeout(uhr);
      abbruch.abort();
    };
  }, [adresse, text]);

  if (!text) return { ergebnis: null, zu: "", laedt: false, fehler: null };
  return { ergebnis: stand.ergebnis, zu: stand.zu, laedt: stand.fertig !== text, fehler: stand.fertig === text ? stand.fehler : null };
}
