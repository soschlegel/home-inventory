"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { OrtDaten } from "@/lib/ort";

const Kontext = createContext<OrtDaten | null>(null);

/** Stellt „Ort wählen“ die Orte bereit. Jede Seite mit diesem Baustein lädt sie mit `ladeOrte` und umhüllt damit ihren Inhalt. */
export function OrteAnbieter({ daten, children }: { daten: OrtDaten; children: ReactNode }) {
  return <Kontext value={daten}>{children}</Kontext>;
}

export function useOrte(): OrtDaten {
  const daten = useContext(Kontext);
  if (!daten) throw new Error("Hier fehlt <OrteAnbieter>.");
  return daten;
}
