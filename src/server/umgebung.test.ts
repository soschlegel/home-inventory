import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminAdressen, anbieterListe, pruefeAnmeldungBeimStart } from "./umgebung";

const RICHTIG = {
  NODE_ENV: "production",
  AUTH_URL: "https://inventar.example.de/",
  APP_URL: "",
  AUTH_SECRET: "0123456789abcdef0123456789abcdef",
  ADMIN_EMAILS: "chef@example.net",
  AUTH_GOOGLE_ID: "id",
  AUTH_GOOGLE_SECRET: "geheim",
  AUTH_OIDC_ISSUER: "",
  AUTH_OIDC_ID: "",
  AUTH_OIDC_SECRET: "",
  AUTH_OIDC_NAME: "",
};
const LEER = { AUTH_URL: "", AUTH_SECRET: "", ADMIN_EMAILS: "", AUTH_GOOGLE_ID: "", AUTH_GOOGLE_SECRET: "" };
const setze = (werte: Record<string, string>) => Object.entries({ ...RICHTIG, ...werte }).forEach(([n, w]) => vi.stubEnv(n, w));
function meldung(werte: Record<string, string>): string {
  setze(werte);
  try {
    pruefeAnmeldungBeimStart();
    return "";
  } catch (fehler) {
    return (fehler as Error).message;
  }
}

const hinweis = vi.spyOn(console, "warn").mockImplementation(() => {});
beforeEach(() => void hinweis.mockClear());
afterEach(() => vi.unstubAllEnvs());

describe("Start in production", () => {
  it("vollständig: startet, AUTH_URL ist danach die reine Herkunft", () => {
    expect(meldung({})).toBe("");
    expect(process.env.AUTH_URL).toBe("https://inventar.example.de");
    expect(meldung({ AUTH_URL: "http://localhost:3500" })).toBe("");
  });

  it("nennt alles auf einmal, was fehlt; APP_URL zählt nicht", () => {
    const text = meldung({ ...LEER, APP_URL: "https://inventar.example.de" });
    for (const name of ["AUTH_URL", "AUTH_SECRET", "ADMIN_EMAILS", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET"]) expect(text).toContain(name);
  });

  it.each([
    ["AUTH_URL", { AUTH_URL: "http://inventar.example.de" }],
    ["AUTH_URL", { AUTH_URL: "http://localhost.boese.example" }],
    ["AUTH_URL", { AUTH_URL: "https://example.de/inventar" }],
    ["AUTH_URL", { AUTH_URL: "inventar.example.de" }],
    ["AUTH_SECRET", { AUTH_SECRET: "zu-kurz" }],
    ["AUTH_GOOGLE_SECRET", { AUTH_GOOGLE_SECRET: " " }],
    ["AUTH_OIDC_NAME", { AUTH_GOOGLE_ID: "", AUTH_GOOGLE_SECRET: "", AUTH_OIDC_ISSUER: "https://idp.example", AUTH_OIDC_ID: "a", AUTH_OIDC_SECRET: "b" }],
    ["AUTH_OIDC_ISSUER", { AUTH_OIDC_ISSUER: "http://idp.example", AUTH_OIDC_ID: "a", AUTH_OIDC_SECRET: "b", AUTH_OIDC_NAME: "c" }],
    ["Eintrag 2", { ADMIN_EMAILS: "chef@example.net, keine-adresse" }],
    ["Eintrag 1", { ADMIN_EMAILS: "test-admin@example.com" }],
  ])("startet nicht und nennt %s", (name, werte) => {
    const text = meldung(werte);
    expect(text).toContain(name);
    for (const wert of ["zu-kurz", "keine-adresse", "chef@", "geheim"]) expect(text).not.toContain(wert);
  });
});

describe("Start in der Entwicklung", () => {
  it("geht ganz ohne Angaben", () => expect(meldung({ ...LEER, NODE_ENV: "development" })).toBe(""));

  it("APP_URL gilt mit Hinweis weiter", () => {
    expect(meldung({ ...LEER, NODE_ENV: "development", APP_URL: "http://localhost:3500" })).toBe("");
    expect(process.env.AUTH_URL).toBe("http://localhost:3500");
    expect(hinweis.mock.calls.flat().join()).toContain("AUTH_URL");
  });

  it("mit Anbieter braucht es auch dort AUTH_SECRET", () => expect(meldung({ NODE_ENV: "development", AUTH_SECRET: "" })).toContain("AUTH_SECRET"));
});

it("Anbieter erscheinen nur vollständig, ohne Geheimnisse", () => {
  setze({ AUTH_OIDC_ISSUER: "https://idp.example", AUTH_OIDC_ID: "a", AUTH_OIDC_SECRET: "b" });
  expect(anbieterListe()).toEqual([{ id: "google", name: "Google" }]);
  setze({ AUTH_GOOGLE_ID: "", AUTH_OIDC_ISSUER: "https://idp.example", AUTH_OIDC_ID: "a", AUTH_OIDC_SECRET: "b", AUTH_OIDC_NAME: "Haus" });
  expect(anbieterListe()).toEqual([{ id: "oidc", name: "Haus" }]);
});

it("ADMIN_EMAILS: getrimmt, klein, ohne Doppelte und Unlesbares", () => {
  vi.stubEnv("ADMIN_EMAILS", " A@Example.net,a@example.net,, b.c+d@example.net,unsinn");
  expect(adminAdressen()).toEqual(["a@example.net", "b.c+d@example.net"]);
});
