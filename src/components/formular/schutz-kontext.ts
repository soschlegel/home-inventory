"use client";

import { createContext, useContext } from "react";

export interface Schutz {
  /** Für Eingaben ohne `input`-Ereignis, etwa gewählte Fotos: Sie gelten jetzt als offen. */
  geaendert(): void;
  /** Nach dem Speichern: Die Eingaben gelten nicht mehr als offen. */
  gespeichert(): void;
  /** Führt `weiter` aus, bei offenen Eingaben erst nach Rückfrage. */
  frage(weiter: () => void): void;
}

export const SchutzKontext = createContext<Schutz | null>(null);

/** Schutz der umgebenden Seite oder des Detailfelds; null in Popups, die ihre Eingaben selbst schützen. */
export function useEingabeSchutz(): Schutz | null {
  return useContext(SchutzKontext);
}
