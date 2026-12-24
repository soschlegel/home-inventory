import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "@/proxy";
import { dateinameImKopf } from "./datei-antwort";
import { leseKoerper, pruefeHerkunft } from "./hochladen";

describe("pruefeHerkunft", () => {
  const pruefe = (kopf: Record<string, string>) => () => pruefeHerkunft(new Headers(kopf));

  beforeEach(() => ["AUTH_URL", "APP_URL"].forEach((name) => vi.stubEnv(name, "")));
  afterEach(() => vi.unstubAllEnvs());

  it("nimmt nur die eigene Adresse an: AUTH_URL, ohne sie den Host", () => {
    expect(pruefe({ origin: "http://localhost:3500", host: "localhost:3500" })).not.toThrow();
    vi.stubEnv("AUTH_URL", "https://inventar.example.de");
    expect(pruefe({ origin: "https://inventar.example.de", host: "app:3000" })).not.toThrow();
    expect(pruefe({ origin: "http://inventar.example.de", host: "inventar.example.de" })).toThrow();
    expect(pruefe({ origin: "https://boese.example", host: "boese.example", "x-forwarded-host": "boese.example" })).toThrow();
  });

  it("lehnt fremde, fehlende und unlesbare Herkunft ab", () => {
    for (const origin of ["https://boese.example", "http://localhost:3501", "null", "", "https://localhost:3500.boese.example"]) {
      expect(pruefe({ origin, host: "localhost:3500" }), origin).toThrow(/nicht aus der App/);
    }
    expect(pruefe({ host: "localhost:3500" })).toThrow();
  });
});

describe("leseKoerper", () => {
  /** Körper ohne Längenangabe, der zählt, wie viel wirklich gelesen wurde */
  function strom(stuecke: number, groesse: number) {
    const stand = { gelesen: 0 };
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        if (stand.gelesen >= stuecke) return c.close();
        stand.gelesen++;
        c.enqueue(new Uint8Array(groesse));
      },
    });
    return { stand, anfrage: new Request("http://x/", { method: "POST", body, duplex: "half" } as RequestInit) };
  }

  it("liest bis zur Grenze", async () => {
    expect((await leseKoerper(strom(4, 25).anfrage, 100)).length).toBe(100);
    expect((await leseKoerper(new Request("http://x/", { method: "POST" }), 100)).length).toBe(0);
  });

  it("bricht beim Einlesen ab, nicht erst danach", async () => {
    const { stand, anfrage } = strom(1000, 25);
    await expect(leseKoerper(anfrage, 100)).rejects.toMatchObject({ status: 413 });
    expect(stand.gelesen).toBeLessThan(10);
  });

  it("glaubt einer zu großen Längenangabe sofort", async () => {
    const { stand, anfrage } = strom(1000, 25);
    const mitLaenge = new Request(anfrage, { headers: { "content-length": "25000" } });
    await expect(leseKoerper(mitLaenge, 100)).rejects.toMatchObject({ status: 413 });
    expect(stand.gelesen).toBeLessThan(3);
  });
});

it("Dateiname im Kopf: Umlaute, Anführungszeichen und Zeilenumbrüche brechen nicht aus", () => {
  const kopf = dateinameImKopf('Küche "neu"; a=b (1)’\r\nX: y.jpg');
  expect(kopf).toBe(`inline; filename="K_che _neu__ a=b (1)___X: y.jpg"; filename*=UTF-8''K%C3%BCche%20%22neu%22%3B%20a%3Db%20%281%29%E2%80%99%0D%0AX%3A%20y.jpg`);
  expect(() => new Headers({ "Content-Disposition": kopf })).not.toThrow();
});

it("am Proxy vorbei läuft nur das Hochladen selbst, das alles selbst prüft", () => {
  const trifft = (pfad: string) => new RegExp(`^${config.matcher}$`).test(pfad);
  expect(trifft("/api/internal/attachments")).toBe(false);
  for (const p of ["/", "/api/internal/attachments/", "/api/internal/attachments/x", "/api/internal/attachmentsx", "/api/internal/search", "/api/attachments/x/file", "/api/attachments/x/preview"]) expect(trifft(p), p).toBe(true);
});
