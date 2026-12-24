// Der ganze Weg der Anmeldung: Server Action, Schein-Anbieter, Rückweg-Route, Auth.js und echte Datenbank.

import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieName, sitzungsCookieName } from "@/lib/sitzungs-cookie";
import type { Akteur, Rolle } from "@/server/access/regeln";
import { db } from "@/server/db";
import { aendereRolle, entzieheZugang, gibFrei } from "@/server/dienste/zugang";
import { hatTestDatenbank, mitFrischerDatenbank } from "@/server/test-hilfe";
import { CLIENT, starteScheinAnbieter, type ScheinAnbieter, type ScheinPerson } from "@/server/test-schein-anbieter";
import { sitzungsStandFuerToken } from "./sitzung";

/** Cookies des Browsers, der sich gerade anmeldet */
let kekse = new Map<string, string>();
class Umleitung extends Error {
  constructor(readonly ziel: string) {
    super(ziel);
  }
}

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "localhost:3999", "x-forwarded-proto": "http", cookie: keksKopf() }),
  cookies: async () => ({
    get: (name: string) => (kekse.has(name) ? { name, value: kekse.get(name) } : undefined),
    set: (name: string, value: string, o?: { maxAge?: number }) => (o?.maxAge === 0 ? kekse.delete(name) : kekse.set(name, value)),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (ziel: string) => {
    throw new Umleitung(ziel);
  },
}));
const { mitAnbieterAnmelden } = await import("@/app/(auth)/login/aktionen");
const { GET } = await import("@/app/api/auth/callback/[provider]/route");

const APP = "http://localhost:3999";
const SITZUNG = sitzungsCookieName(APP);
const GOOGLE = "https://accounts.google.com";
const CHEF = "chef@example.net";
const ANNA = "anna@example.net";
const chef: Akteur = { nutzer: { id: "chef", email: CHEF, name: "Chef", rolle: "ADMIN" } };
const keksKopf = () => [...kekse].map(([n, w]) => `${n}=${w}`).join("; ");
const person = (sub: string, email: string, mehr: Partial<ScheinPerson> = {}): ScheinPerson => ({ sub, email, email_verified: true, name: sub, ...mehr });

describe.skipIf(!hatTestDatenbank)("Anmeldung über einen Anbieter", () => {
  mitFrischerDatenbank();
  let google: ScheinAnbieter;
  let oidc: ScheinAnbieter;
  const protokoll = vi.spyOn(console, "error").mockImplementation(() => {});

  beforeAll(async () => {
    google = await starteScheinAnbieter({ aussteller: GOOGLE });
    oidc = await starteScheinAnbieter();
  });
  afterAll(() => Promise.all([google.beende(), oidc.beende()]));

  beforeEach(() => {
    kekse = new Map();
    protokoll.mockClear();
    google.verfaelscht = {};
    oidc.verfaelscht = {};
    const env = {
      AUTH_URL: APP,
      AUTH_SECRET: "nur-fuer-tests-0123456789-0123456789",
      ADMIN_EMAILS: ` Chef@Example.net , zweiter@example.net`,
      AUTH_GOOGLE_ID: CLIENT.id,
      AUTH_GOOGLE_SECRET: CLIENT.secret,
      AUTH_OIDC_ISSUER: oidc.basis,
      AUTH_OIDC_ID: CLIENT.id,
      AUTH_OIDC_SECRET: CLIENT.secret,
      AUTH_OIDC_NAME: "Haus-IDP",
    };
    for (const [name, wert] of Object.entries(env)) vi.stubEnv(name, wert);
    // Was an Google ginge, landet beim Schein-Anbieter.
    const echt = globalThis.fetch;
    vi.stubGlobal("fetch", (ziel: string | URL | Request, o?: RequestInit) => echt(String(ziel).replace(GOOGLE, google.basis), o));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  /** Klick auf den Knopf; liefert die Adresse beim Anbieter. */
  async function starte(anbieter: "google" | "oidc", zurueck = "/"): Promise<string> {
    const daten = new FormData();
    daten.set("anbieter", anbieter);
    daten.set("zurueck", zurueck);
    const fehler = await mitAnbieterAnmelden(daten).catch((f: unknown) => f);
    if (fehler instanceof Umleitung) return fehler.ziel;
    throw fehler ?? new Error("keine Weiterleitung");
  }
  /** Der Anbieter meldet `wer` an und schickt den Browser zurück. */
  async function beimAnbieter(adresse: string, wer: ScheinPerson | null): Promise<string> {
    const schein = adresse.startsWith(GOOGLE) ? google : oidc;
    schein.person = wer;
    return (await fetch(adresse, { redirect: "manual" })).headers.get("location")!;
  }
  /** Rückweg in die App; liefert das Ziel der Weiterleitung ohne die eigene Herkunft. */
  async function zurueckInDieApp(adresse: string): Promise<string> {
    const antwort = await GET(new NextRequest(adresse, { headers: { cookie: keksKopf() } }));
    for (const zeile of antwort.headers.getSetCookie()) {
      const [, name, wert] = /^([^=]+)=([^;]*)/.exec(zeile)!;
      if (wert === "" || /max-age=0/i.test(zeile)) kekse.delete(name);
      else kekse.set(name, wert);
      expect(zeile).toMatch(/HttpOnly/i);
      expect(zeile).toMatch(/SameSite=Lax/i);
    }
    expect(antwort.headers.get("cache-control")).toBe("no-store");
    return antwort.headers.get("location")!.replace(APP, "");
  }
  const meldeAn = async (wer: ScheinPerson | null, anbieter: "google" | "oidc" = "google", zurueck?: string) =>
    zurueckInDieApp(await beimAnbieter(await starte(anbieter, zurueck), wer));

  const stand = () => sitzungsStandFuerToken(kekse.get(SITZUNG));
  const rolle = async () => {
    const s = await stand();
    return s.stand === "ok" ? s.akteur.nutzer.rolle : s.stand;
  };
  const anzahl = async () => [await db.user.count(), await db.account.count(), await db.session.count()];
  const freigeben = (email: string, r: Rolle = "EDITOR") => gibFrei(chef, { email, rolle: r });

  it("Administrator aus ADMIN_EMAILS, ohne Groß/Klein: angemeldet, ohne Tokens gespeichert, im AuditLog", async () => {
    expect(await meldeAn(person("g-1", "CHEF@example.NET"), "google", "/locations?open=1")).toBe("/locations?open=1");
    expect(await stand()).toMatchObject({ stand: "ok", akteur: { nutzer: { email: CHEF, name: "g-1", rolle: "ADMIN" } } });
    expect(await anzahl()).toEqual([1, 1, 1]);
    expect(Object.keys((await db.account.findFirstOrThrow()) as object).sort()).toEqual(["createdAt", "provider", "providerAccountId", "type", "userId"]);
    expect(await db.auditLog.findMany({ select: { aktion: true } })).toEqual([{ aktion: "anmelden" }]);
    expect((await db.user.findFirstOrThrow()).letzteAnmeldungAm).not.toBeNull();
    // Von den Zwischenschritten bleibt höchstens das Ziel.
    expect([...kekse.keys()].filter((n) => ![SITZUNG, cookieName(APP, "ziel"), cookieName(APP, "csrf")].includes(n))).toEqual([]);
  });

  it("fragt mit PKCE, state und nonce; Google zeigt die Kontenwahl", async () => {
    await meldeAn(person("g-1", CHEF));
    const frage = Object.fromEntries(google.letzteAnfrage);
    expect(frage).toMatchObject({ code_challenge_method: "S256", prompt: "select_account", redirect_uri: `${APP}/api/auth/callback/google`, scope: "openid profile email" });
    for (const name of ["state", "nonce", "code_challenge"]) expect(frage[name]?.length, name).toBeGreaterThan(20);
  });

  it("freigegebene Adresse bekommt ihre Rolle; ADMIN_EMAILS geht vor einer Freigabe", async () => {
    await freigeben("Anna@Example.net", "VIEWER");
    await meldeAn(person("g-2", ANNA));
    expect(await rolle()).toBe("VIEWER");
    await db.freigabe.create({ data: { email: CHEF, rolle: "VIEWER", freigegebenVonId: "x" } });
    await meldeAn(person("g-1", CHEF));
    expect(await rolle()).toBe("ADMIN");
  });

  it.each([
    ["nicht zugelassen", person("g-9", "fremd@example.net"), "not-allowed"],
    ["andere Schreibweise bei Gmail", person("g-9", "an.na+x@example.net"), "not-allowed"],
    ["Test-Person", person("g-9", "test-admin@example.com"), "not-allowed"],
    ["nicht bestätigt", person("g-9", CHEF, { email_verified: false }), "not-verified"],
    ["bestätigt nur als Text", person("g-9", CHEF, { email_verified: "true" }), "not-verified"],
    ["ohne Angabe zur Bestätigung", person("g-9", CHEF, { email_verified: undefined }), "not-verified"],
    ["ohne Adresse", person("g-9", CHEF, { email: undefined }), "not-verified"],
    ["ähnliches Zeichen (Kelvin)", person("g-9", "\u212Aarl@example.net"), "not-verified"],
  ])("%s: abgelehnt, nichts angelegt", async (_, wer, grund) => {
    await freigeben(ANNA);
    await freigeben("karl@example.net");
    await db.user.create({ data: { email: "karl@example.net" } });
    for (const anbieter of ["google", "oidc"] as const) expect(await meldeAn(wer, anbieter)).toBe(`/login?error=${grund}`);
    expect(await anzahl()).toEqual([1, 0, 0]);
    expect(kekse.has(SITZUNG)).toBe(false);
  });

  it("herabgesetzte Rolle und entzogener Zugang gelten bei der nächsten Anfrage; danach geht eine neue Freigabe wieder", async () => {
    const { id } = await freigeben(ANNA);
    await meldeAn(person("g-2", ANNA));
    expect(await rolle()).toBe("EDITOR");
    await aendereRolle(chef, id, 1, { rolle: "VIEWER" });
    expect(await rolle()).toBe("VIEWER");
    await entzieheZugang(chef, id);
    expect(await rolle()).toBe("keine");
    expect(await anzahl()).toEqual([1, 0, 0]);
    expect(await meldeAn(person("g-2", ANNA))).toBe("/login?error=not-allowed");
    await freigeben(ANNA);
    await meldeAn(person("g-neu", ANNA));
    expect(await rolle()).toBe("EDITOR");
    expect(await anzahl()).toEqual([1, 1, 1]);
  });

  it("aus ADMIN_EMAILS gestrichen: nächste Anfrage abgewiesen, alle Sitzungen gelöscht", async () => {
    await meldeAn(person("g-1", CHEF));
    kekse = new Map([[SITZUNG, kekse.get(SITZUNG)!]]);
    vi.stubEnv("ADMIN_EMAILS", "zweiter@example.net");
    expect(await rolle()).toBe("entzogen");
    expect(await rolle()).toBe("keine");
    expect(await db.session.count()).toBe(0);
  });

  it("jede Anmeldung ist eine neue Sitzung und beendet die bisherige", async () => {
    await meldeAn(person("g-1", CHEF));
    const erste = kekse.get(SITZUNG);
    await meldeAn(person("g-1", CHEF));
    expect(kekse.get(SITZUNG)).not.toBe(erste);
    expect(await sitzungsStandFuerToken(erste)).toEqual({ stand: "keine" });
    expect(await anzahl()).toEqual([1, 1, 1]);
  });

  it("anderes Konto bei offener Sitzung meldet die andere Person an, statt das Konto zu verknüpfen", async () => {
    await freigeben(ANNA);
    await meldeAn(person("g-1", CHEF));
    await meldeAn(person("g-2", ANNA));
    expect(await stand()).toMatchObject({ akteur: { nutzer: { email: ANNA, rolle: "EDITOR" } } });
    expect(await anzahl()).toEqual([2, 2, 1]);
  });

  it("zweiter Anbieter mit derselben Adresse führt zur selben Person", async () => {
    await meldeAn(person("g-1", CHEF));
    await meldeAn(person("idp-1", CHEF), "oidc");
    expect(await rolle()).toBe("ADMIN");
    expect(await anzahl()).toEqual([1, 2, 1]);
    expect((await db.account.findMany()).map((a) => a.provider).sort()).toEqual(["google", `oidc:${oidc.basis}`]);
  });

  it("zweites Konto beim selben Anbieter mit derselben Adresse übernimmt die Person nicht", async () => {
    await meldeAn(person("g-1", CHEF));
    kekse = new Map();
    expect(await meldeAn(person("g-anders", CHEF))).toBe("/login?error=other-account");
    expect(await anzahl()).toEqual([1, 1, 1]);
  });

  it("gleiche Kennung bei einem anderen Aussteller ist eine andere Person", async () => {
    await freigeben(ANNA);
    await meldeAn(person("1", CHEF), "oidc");
    const neu = await starteScheinAnbieter();
    vi.stubEnv("AUTH_OIDC_ISSUER", neu.basis);
    try {
      neu.person = person("1", ANNA);
      const zurueck = (await fetch(await starte("oidc"), { redirect: "manual" })).headers.get("location")!;
      expect(await zurueckInDieApp(zurueck)).toBe("/");
    } finally {
      await neu.beende();
    }
    expect(await stand()).toMatchObject({ akteur: { nutzer: { email: ANNA } } });
    expect((await db.user.findMany()).map((n) => n.email).sort()).toEqual([ANNA, CHEF]);
  });

  describe("geänderte Adresse beim Anbieter", () => {
    it("zugelassen: dieselbe Person mit neuer Adresse", async () => {
      await meldeAn(person("g-1", CHEF));
      await meldeAn(person("g-1", "zweiter@example.net"));
      expect(await stand()).toMatchObject({ akteur: { nutzer: { email: "zweiter@example.net", rolle: "ADMIN" } } });
      expect(await anzahl()).toEqual([1, 1, 1]);
      expect(await db.auditLog.count({ where: { aktion: "adresse-aendern" } })).toBe(1);
    });

    it("nicht zugelassen: abgelehnt, auch die offenen Sitzungen enden", async () => {
      await meldeAn(person("g-1", CHEF));
      const alt = kekse.get(SITZUNG);
      kekse = new Map();
      expect(await meldeAn(person("g-1", "neu@example.net"))).toBe("/login?error=not-allowed");
      expect(await sitzungsStandFuerToken(alt)).toEqual({ stand: "keine" });
      expect((await db.user.findFirstOrThrow()).email).toBe(CHEF);
    });

    it("gehört schon jemand anderem: abgelehnt, beide bleiben wie sie sind", async () => {
      await freigeben(ANNA);
      await meldeAn(person("g-1", CHEF));
      kekse = new Map();
      await meldeAn(person("g-2", ANNA));
      kekse = new Map();
      expect(await meldeAn(person("g-2", CHEF))).toBe("/login?error=address-taken");
      const personen = await db.user.findMany({ include: { accounts: true }, orderBy: { email: "asc" } });
      expect(personen.map((p) => [p.email, p.accounts.map((a) => a.providerAccountId)])).toEqual([[ANNA, ["g-2"]], [CHEF, ["g-1"]]]);
    });
  });

  describe("verfälschte Antworten", () => {
    const abgelehnt = async (ziel: string) => {
      expect(ziel).toMatch(/^\/login\?error=\w+$/);
      expect(await anzahl()).toEqual([0, 0, 0]);
      expect(kekse.has(SITZUNG)).toBe(false);
      // Protokoll: Fehlerart ja, Adresse und Token nein
      const text = protokoll.mock.calls.flat().map(String).join("\n");
      expect(text).toContain("Anmeldung gescheitert: ");
      expect(text).not.toMatch(/@|eyJ/);
    };

    it.each([
      ["falsche nonce", { nonce: "falsch" }],
      ["fehlende nonce", { nonce: undefined }],
      ["abgelaufen", { iat: 1_700_000_000, exp: 1_700_000_300 }],
      ["falscher Aussteller", { iss: "https://boese.example" }],
      ["für eine andere App", { aud: "andere-app" }],
    ])("ID-Token: %s", async (_, verfaelscht) => {
      for (const [id, schein] of [["google", google], ["oidc", oidc]] as const) {
        schein.verfaelscht = verfaelscht;
        await abgelehnt(await meldeAn(person("g-1", CHEF), id));
      }
    });

    it("falscher state: abgelehnt, bevor der Code eingelöst wird", async () => {
      const vorher = google.tokenAnfragen;
      const adresse = new URL(await beimAnbieter(await starte("google"), person("g-1", CHEF)));
      adresse.searchParams.set("state", "falsch");
      await abgelehnt(await zurueckInDieApp(adresse.href));
      expect(google.tokenAnfragen).toBe(vorher);
    });

    it("Rückweg in einem anderen Browser (untergeschobene Anmeldung)", async () => {
      const adresse = await beimAnbieter(await starte("google"), person("g-1", CHEF));
      kekse = new Map();
      await abgelehnt(await zurueckInDieApp(adresse));
    });

    it("Cookies eines anderen Anbieters passen nicht", async () => {
      const adresse = await beimAnbieter(await starte("google"), person("g-1", CHEF));
      await abgelehnt(await zurueckInDieApp(adresse.replace("/callback/google", "/callback/oidc")));
    });
  });

  it("ein Code gilt nur einmal", async () => {
    const adresse = await beimAnbieter(await starte("google"), person("g-1", CHEF));
    const vorher = new Map(kekse);
    expect(await zurueckInDieApp(adresse)).toBe("/");
    kekse = vorher;
    expect(await zurueckInDieApp(adresse)).toMatch(/^\/login\?error=/);
    expect(await db.session.count()).toBe(1);
  });

  it("Abbruch beim Anbieter und nicht erreichbarer Anbieter", async () => {
    expect(await meldeAn(null)).toBe("/login?reason=cancelled");
    vi.stubEnv("AUTH_OIDC_ISSUER", "http://127.0.0.1:9");
    expect(await starte("oidc")).toMatch(/^(http:\/\/localhost:3999)?\/login\?error=/);
    vi.stubEnv("AUTH_OIDC_SECRET", "");
    expect(await starte("oidc")).toBe("/login?error=provider");
    expect(await anzahl()).toEqual([0, 0, 0]);
  });

  it("führt nach der Anmeldung nie aus der App hinaus", async () => {
    for (const ziel of ["https://boese.example/", "//boese.example", "/\\boese.example", "/.//boese.example", "javascript:alert(1)", "/api/internal/search"]) {
      kekse = new Map();
      expect(await meldeAn(person("g-1", CHEF), "google", ziel), ziel).toBe("/");
    }
  });
});
