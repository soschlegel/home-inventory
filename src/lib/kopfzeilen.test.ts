import { describe, expect, it } from "vitest";
import { brauchtAnmeldung, erzeugeNonce, istApi, seitenRichtlinie, sicherheitsKopfzeilen } from "./kopfzeilen";
import { istHttps, sitzungsCookieName } from "./sitzungs-cookie";

const NONCE = "AAAAAAAAAAAAAAAAAAAAAA==";

/** Zerlegt eine Richtlinie in Direktive → Werte. */
function zerlege(richtlinie: string): Record<string, string> {
  return Object.fromEntries(richtlinie.split("; ").map((teil) => [teil.split(" ")[0], teil.split(" ").slice(1).join(" ")]));
}

describe("seitenRichtlinie", () => {
  it("Skripte nur mit Nonce, kein Einbetten, Formulare nur an die eigene Adresse", () => {
    const r = zerlege(seitenRichtlinie({ nonce: NONCE }));
    expect(r["script-src"]).toBe(`'self' 'nonce-${NONCE}' 'strict-dynamic'`);
    expect(r["default-src"]).toBe("'self'");
    expect(r["connect-src"]).toBe("'self'");
    expect(r["img-src"]).toBe("'self' blob:");
    expect(r["form-action"]).toBe("'self'");
    for (const name of ["object-src", "base-uri", "frame-ancestors"]) expect(r[name], name).toBe("'none'");
  });

  it("Entwicklungsserver: eval und WebSocket, kein upgrade-insecure-requests", () => {
    const r = zerlege(seitenRichtlinie({ nonce: NONCE, dev: true, https: true }));
    expect(r["script-src"]).toContain("'unsafe-eval'");
    expect(r["connect-src"]).toBe("'self' ws: wss:");
    expect(r).not.toHaveProperty("upgrade-insecure-requests");
    expect(seitenRichtlinie({ nonce: NONCE, https: true })).toMatch(/; upgrade-insecure-requests$/);
  });

  it("nimmt nur eine saubere Nonce; erzeugte sind jedes Mal neu", () => {
    expect(() => seitenRichtlinie({ nonce: "abc'; script-src *" })).toThrow();
    const nonce = erzeugeNonce();
    expect(nonce).not.toBe(erzeugeNonce());
    expect(() => seitenRichtlinie({ nonce })).not.toThrow();
  });
});

it("HSTS und Secure-Cookie nur bei https", () => {
  expect(sicherheitsKopfzeilen({ https: false })).not.toHaveProperty("Strict-Transport-Security");
  expect(sicherheitsKopfzeilen({ https: true })["Strict-Transport-Security"]).toBe("max-age=31536000");
  expect([istHttps(" HTTPS://inventar.example.de"), istHttps("http://localhost:3500"), istHttps(undefined)]).toEqual([true, false, false]);
  expect(sitzungsCookieName("https://inventar.example.de")).toBe("__Secure-inventar.sitzung");
  expect(sitzungsCookieName("http://localhost:3500")).toBe("inventar.sitzung");
});

describe("brauchtAnmeldung", () => {
  it("offen sind nur Anmeldeseite, Health und Bausteine der Seiten", () => {
    for (const p of ["/login", "/api/auth/callback/google", "/api/auth/callback/oidc", "/api/health", "/icon.svg", "/_next/data/x.json"]) expect(brauchtAnmeldung(p), p).toBe(false);
  });

  it("alles andere ist geschlossen, auch Pfade mit Dateiendung und ähnliche Namen", () => {
    for (const p of ["/", "/locations", "/locations/x.png", "/login/x", "/loginx", "/api/healthx", "/api/auth/session", "/api/auth/callback/github", "/settings/access", "/api/v1/locations", "/datei.pdf"]) {
      expect(brauchtAnmeldung(p), p).toBe(true);
    }
  });

  it("erkennt API-Routen", () => {
    expect([istApi("/api"), istApi("/api/v1/locations"), istApi("/apis"), istApi("/locations")]).toEqual([true, true, false, false]);
  });
});
