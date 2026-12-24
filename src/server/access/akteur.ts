import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { anmeldeAdresse, PFAD_KOPF } from "@/lib/rueckweg";
import { leseSitzungsToken } from "@/server/anmeldung/cookie";
import { sitzungsStandFuerToken, type SitzungsStand } from "@/server/anmeldung/sitzung";
import { NichtAngemeldetFehler } from "./fehler";
import type { Akteur } from "./regeln";

/** Stand der Sitzung dieser Anfrage (je Anfrage einmal aus der Datenbank). */
export const ladeSitzungsStand = cache(async (): Promise<SitzungsStand> => sitzungsStandFuerToken(await leseSitzungsToken()));

/** Für Server Actions und Routen: wirft NichtAngemeldetFehler (401). */
export async function verlangeAkteur(): Promise<Akteur> {
  const stand = await ladeSitzungsStand();
  if (stand.stand !== "ok") throw new NichtAngemeldetFehler();
  return stand.akteur;
}

/**
 * Für Seiten: Unangemeldete gehen zur Anmeldung. Jede Seite unter `(app)` ruft das selbst auf: Next.js rendert Layout und
 * Seite unabhängig voneinander, eine Prüfung nur im Layout schützt den Inhalt der Seite nicht.
 */
export async function akteurFuerSeite(): Promise<Akteur> {
  const stand = await ladeSitzungsStand();
  if (stand.stand !== "ok") {
    const ziel = (await headers()).get(PFAD_KOPF);
    redirect(anmeldeAdresse(ziel, stand.stand === "keine" ? {} : { reason: stand.stand === "abgelaufen" ? "expired" : "revoked" }));
  }
  return stand.akteur;
}
