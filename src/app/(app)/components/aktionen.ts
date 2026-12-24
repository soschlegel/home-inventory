"use server";

import { z } from "zod";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { fuehreAus } from "@/server/aktion";
import { pruefe } from "@/server/dienste/gemeinsam";

const SCHEMA = z.object({ name: z.string().trim().min(1, "Bitte einen Namen angeben.") });

/** Prüft die Eingabe wie ein echter Dienst, speichert aber nichts. */
export async function beispielSpeichern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus(async (akteur) => {
    if (process.env.NODE_ENV === "production") throw new NichtGefundenFehler();
    verlangeSchreiben(akteur);
    pruefe(SCHEMA, Object.fromEntries(daten));
  });
}
