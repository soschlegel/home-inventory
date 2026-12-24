// Eingerichtete Anmeldeanbieter für Auth.js.

import { customFetch } from "next-auth";
import type { Provider } from "next-auth/providers";
import Google from "next-auth/providers/google";
import { eingerichteteAnbieter, istSichereAdresse, type AnbieterId } from "@/server/umgebung";
import { normalisiereAdresse } from "./adresse";

const ZEITLIMIT_MS = 10_000;

/**
 * Abrufe beim Anbieter: nur https und mit Zeitlimit. Auth.js prüft die Signatur des ID-Tokens nicht, sondern verlässt sich darauf, es über
 * TLS direkt vom Anbieter zu bekommen; ein http-Endpunkt in dessen Angaben würde das aushebeln.
 */
const abruf: typeof fetch = (ziel, optionen) => {
  const adresse = ziel instanceof Request ? ziel.url : String(ziel);
  if (!istSichereAdresse(adresse)) throw new Error("Der Anbieter nennt eine Adresse ohne https.");
  return fetch(ziel, { ...optionen, signal: AbortSignal.timeout(ZEITLIMIT_MS) });
};

const GEMEINSAM = {
  checks: ["pkce", "state", "nonce"] as ("pkce" | "state" | "nonce")[],
  // Verknüpft nur, was pruefeAnmeldung vorher durchgelassen hat: bestätigte und zugelassene Adressen.
  allowDangerousEmailAccountLinking: true,
  // Die Tokens des Anbieters braucht niemand mehr; keines wird gespeichert.
  account: () => ({}),
  profile: (profil: { sub?: string | null; name?: unknown; email?: unknown }) => ({
    id: profil.sub ?? undefined,
    name: typeof profil.name === "string" ? profil.name.trim().slice(0, 200) || null : null,
    email: normalisiereAdresse(String(profil.email ?? "")),
  }),
  [customFetch]: abruf,
};

export function anbieterFuerAuth(): Provider[] {
  const { google, oidc } = eingerichteteAnbieter();
  return [
    ...(google ? [Google({ ...GEMEINSAM, clientId: google.id, clientSecret: google.secret })] : []),
    ...(oidc
      ? [{ ...GEMEINSAM, id: "oidc", name: oidc.name, type: "oidc" as const, issuer: oidc.issuer, clientId: oidc.id, clientSecret: oidc.secret }]
      : []),
  ];
}

/**
 * Name, unter dem die Verknüpfung gespeichert ist. Eine Nutzerkennung gilt nur beim selben Aussteller; ohne ihn im Namen käme nach einem
 * Wechsel des IDP womöglich jemand in ein fremdes Konto.
 */
export function kontoAnbieter(id: string): string {
  return id === ("oidc" satisfies AnbieterId) ? `oidc:${eingerichteteAnbieter().oidc?.issuer ?? ""}` : id;
}
