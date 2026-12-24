// Kleiner OpenID-Connect-Anbieter mit signierten ID-Tokens. Nur in Tests und Prüfskripten verwenden, nie aus der App.

import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export interface ScheinPerson {
  sub: string;
  email?: string;
  email_verified?: unknown;
  name?: string;
}

export const CLIENT = { id: "schein-client", secret: "schein-geheimnis" };

export interface ScheinAnbieter {
  /** Adresse des Servers */
  basis: string;
  /** Wer sich als Nächstes anmeldet; null bricht beim Anbieter ab. */
  person: ScheinPerson | null;
  /** Überschreibt Angaben im nächsten ID-Token, z. B. `{ iss: "https://falsch.example" }`. */
  verfaelscht: Record<string, unknown>;
  /** Anfragen an den Token-Endpunkt */
  tokenAnfragen: number;
  /** Angaben des letzten Aufrufs der Anmeldeseite */
  letzteAnfrage: URLSearchParams;
  beende(): Promise<void>;
}

const b64 = (wert: unknown) => Buffer.from(JSON.stringify(wert)).toString("base64url");

/** `aussteller`: Name im Token und in allen Adressen, falls er vom Server abweicht (Google); Abrufe dorthin lenkt der Test um. */
export async function starteScheinAnbieter({ aussteller, port = 0 }: { aussteller?: string; port?: number } = {}): Promise<ScheinAnbieter> {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const codes = new Map<string, { person: ScheinPerson; anfrage: URLSearchParams }>();
  let iss = "";

  const signiere = (inhalt: object) => {
    const text = `${b64({ alg: "RS256", kid: "schein", typ: "JWT" })}.${b64(inhalt)}`;
    return `${text}.${createSign("RSA-SHA256").update(text).sign(privateKey, "base64url")}`;
  };

  function tausche(kopf: string | undefined, daten: URLSearchParams): object {
    const code = daten.get("code") ?? "";
    const eintrag = codes.get(code);
    codes.delete(code);
    if (kopf !== `Basic ${Buffer.from(`${CLIENT.id}:${CLIENT.secret}`).toString("base64")}`) return { error: "invalid_client" };
    const probe = createHash("sha256").update(daten.get("code_verifier") ?? "").digest("base64url");
    if (!eintrag || probe !== eintrag.anfrage.get("code_challenge") || daten.get("redirect_uri") !== eintrag.anfrage.get("redirect_uri")) return { error: "invalid_grant" };
    const jetzt = Math.floor(Date.now() / 1000);
    const id_token = signiere({ iss, aud: CLIENT.id, iat: jetzt, exp: jetzt + 300, nonce: eintrag.anfrage.get("nonce") ?? undefined, ...eintrag.person, ...anbieter.verfaelscht });
    return { access_token: randomBytes(16).toString("hex"), token_type: "Bearer", expires_in: 300, id_token };
  }

  async function antworte(anfrage: IncomingMessage, antwort: ServerResponse) {
    const url = new URL(anfrage.url ?? "/", anbieter.basis);
    const json = (inhalt: object, status = 200) => antwort.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(inhalt));
    if (url.pathname === "/.well-known/openid-configuration") {
      return json({
        issuer: iss,
        authorization_endpoint: `${iss}/authorize`,
        token_endpoint: `${iss}/token`,
        userinfo_endpoint: `${iss}/userinfo`,
        jwks_uri: `${iss}/jwks`,
        response_types_supported: ["code"],
        code_challenge_methods_supported: ["S256"],
      });
    }
    if (url.pathname === "/jwks") return json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "schein", alg: "RS256", use: "sig" }] });
    if (url.pathname === "/authorize") {
      anbieter.letzteAnfrage = url.searchParams;
      const zurueck = new URL(url.searchParams.get("redirect_uri") ?? "");
      zurueck.searchParams.set("state", url.searchParams.get("state") ?? "");
      if (anbieter.person) {
        const code = randomBytes(16).toString("hex");
        codes.set(code, { person: anbieter.person, anfrage: url.searchParams });
        zurueck.searchParams.set("code", code);
      } else zurueck.searchParams.set("error", "access_denied");
      return antwort.writeHead(302, { Location: zurueck.href }).end();
    }
    if (url.pathname === "/token") {
      anbieter.tokenAnfragen++;
      let koerper = "";
      for await (const teil of anfrage) koerper += teil;
      const ergebnis = tausche(anfrage.headers.authorization, new URLSearchParams(koerper));
      return json(ergebnis, "error" in ergebnis ? 400 : 200);
    }
    json({}, 404);
  }

  const server = createServer((anfrage, antwort) => void antworte(anfrage, antwort));
  await new Promise<void>((fertig) => server.listen(port, "127.0.0.1", fertig));
  const anbieter: ScheinAnbieter = {
    basis: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    person: null,
    verfaelscht: {},
    tokenAnfragen: 0,
    letzteAnfrage: new URLSearchParams(),
    beende: () => {
      server.closeAllConnections();
      return new Promise((fertig) => server.close(() => fertig()));
    },
  };
  iss = aussteller ?? anbieter.basis;
  return anbieter;
}
