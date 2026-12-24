"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { sicheresZiel } from "@/lib/rueckweg";
import { VerbotenFehler } from "@/server/access/fehler";
import { istRolle } from "@/server/access/regeln";
import { leseSitzungsToken, setzeSitzungsCookie } from "@/server/anmeldung/cookie";
import { beendeSitzung } from "@/server/anmeldung/sitzung";
import { erstelleTestSitzung } from "@/server/anmeldung/test-anmeldung";
import { signIn } from "@/server/auth";
import { anbieterListe } from "@/server/umgebung";

/** Leitet zum Anbieter weiter. Zurück geht es über /api/auth/callback. */
export async function mitAnbieterAnmelden(daten: FormData) {
  const anbieter = anbieterListe().find((a) => a.id === daten.get("anbieter"));
  if (!anbieter) redirect("/login?error=provider");
  try {
    // Google fragt sonst nicht nach, wenn nur ein Konto angemeldet ist: Nach einer Ablehnung käme man nie zu einem anderen.
    await signIn(anbieter.id, { redirectTo: sicheresZiel(daten.get("zurueck")) }, anbieter.id === "google" ? { prompt: "select_account" } : {});
  } catch (fehler) {
    if (fehler instanceof AuthError) redirect("/login?error=provider");
    throw fehler;
  }
}

/** Test-Anmeldung; `erstelleTestSitzung` lehnt ab, wo der Schalter sie nicht erlaubt. */
export async function testAnmelden(daten: FormData) {
  const rolle = daten.get("rolle");
  if (!istRolle(rolle)) throw new VerbotenFehler("Unbekannte Rolle.");
  const { sessionToken, expires } = await erstelleTestSitzung(rolle);
  const bisher = await leseSitzungsToken();
  if (bisher) await beendeSitzung(bisher);
  await setzeSitzungsCookie(sessionToken, expires);
  redirect(sicheresZiel(daten.get("zurueck")));
}
