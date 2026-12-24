import { afterEach, describe, expect, it, vi } from "vitest";
import { fehlerAntwort, mitFehlerbehandlung } from "./antwort";
import { EingabeFehler, KonfliktFehler, NichtAngemeldetFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "./fehler";

afterEach(() => vi.restoreAllMocks());

describe("fehlerAntwort", () => {
  it.each([
    [new NichtAngemeldetFehler(), 401],
    [new VerbotenFehler(), 403],
    [new NichtGefundenFehler(), 404],
    [new KonfliktFehler(), 409],
    [new RegelFehler("In Gebrauch."), 422],
  ])("%s → %i mit Meldung", async (fehler, status) => {
    const antwort = fehlerAntwort(fehler);
    expect(antwort.status).toBe(status);
    expect(await antwort.json()).toEqual({ fehler: fehler.message });
  });

  it("Eingabefehler nennt die Felder", async () => {
    const antwort = fehlerAntwort(new EingabeFehler({ name: "Bitte einen Namen angeben." }));
    expect(antwort.status).toBe(400);
    expect(await antwort.json()).toEqual({
      fehler: "Bitte die markierten Felder prüfen.",
      felder: { name: "Bitte einen Namen angeben." },
    });
  });

  it("Unbekanntes wird 500 und verrät nichts", async () => {
    const protokoll = vi.spyOn(console, "error").mockImplementation(() => {});
    const antwort = fehlerAntwort(new Error("Passwort der Datenbank: geheim"));
    expect(antwort.status).toBe(500);
    expect(await antwort.json()).toEqual({ fehler: "Interner Fehler." });
    expect(protokoll).toHaveBeenCalledOnce();
  });
});

describe("mitFehlerbehandlung", () => {
  it("reicht Antworten durch und fängt geworfene Fehler", async () => {
    expect((await mitFehlerbehandlung(async () => new Response("gut"))()).status).toBe(200);
    const wirft = mitFehlerbehandlung(async (id: string) => {
      throw new NichtGefundenFehler(`${id} fehlt.`);
    });
    const antwort = await wirft("x1");
    expect(antwort.status).toBe(404);
    expect(await antwort.json()).toEqual({ fehler: "x1 fehlt." });
  });
});
