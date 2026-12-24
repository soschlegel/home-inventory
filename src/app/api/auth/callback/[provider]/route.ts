import type { NextRequest } from "next/server";
import { handlers } from "@/server/auth";

/**
 * Rückweg vom Anbieter. Die übrigen Adressen von Auth.js (Sitzung, Anbieterliste, Abmelden …) gibt es absichtlich nicht: Die Anmeldung
 * startet eine Server Action, alles andere macht die App selbst.
 */
export async function GET(anfrage: NextRequest): Promise<Response> {
  const abgebrochen = anfrage.nextUrl.searchParams.get("error") === "access_denied";
  const antwort = abgebrochen ? new Response(null, { status: 303, headers: { Location: "/login?reason=cancelled" } }) : new Response(null, await handlers.GET(anfrage));
  antwort.headers.set("Cache-Control", "no-store");
  return antwort;
}
