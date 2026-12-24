import { z } from "zod";
import type { Verleih } from "@/generated/prisma/client";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import type { Tx } from "@/server/db";
import * as feld from "./felder";
import { sperreZeile } from "./transaktion";

/** Angaben eines Exemplars außer Menge und Ort */
export const EXEMPLAR_ANGABEN = {
  zustand: z.preprocess((v) => (v === "" ? null : v), z.enum(["NEU", "GUT", "ABGENUTZT", "DEFEKT"], "Bitte einen Zustand wählen.").nullable().optional()),
  seriennummer: feld.zeile(120),
  kaufdatum: feld.tag,
  kaufpreisCent: feld.cent,
  kauflink: feld.link,
  garantieBis: feld.tag,
  ablaufAm: feld.tag,
  notiz: feld.text(),
};

/** Sperrt ein Exemplar und liest es mit seinem offenen Verleih. */
export async function gesperrtesExemplar(tx: Tx, id: string) {
  await sperreZeile(tx, "Exemplar", id);
  const exemplar = await tx.exemplar.findUnique({
    where: { id },
    include: { verleihe: { where: { zurueckAm: null } }, gegenstand: { select: { name: true, einheit: { select: { name: true, mehrzahl: true } } } } },
  });
  if (!exemplar) throw new NichtGefundenFehler("Dieses Exemplar gibt es nicht mehr.");
  return exemplar;
}

/** Ein verliehenes Exemplar bleibt, wie es ist, bis es zurück ist. `was` z. B. „umgelagert“ */
export function pruefeNichtVerliehen({ verleihe }: { verleihe: Verleih[] }, was: string): void {
  if (verleihe.length > 0) throw new RegelFehler(`Verliehen an ${verleihe[0].an}: kann erst nach der Rückgabe ${was} werden.`);
}

export function pruefeNichtAusgebucht({ ausgebuchtAm }: { ausgebuchtAm: Date | null }): void {
  if (ausgebuchtAm) throw new RegelFehler("Das Exemplar ist ausgebucht. Bitte zuerst zurückholen.");
}
