import { afterEach, describe, expect, it, vi } from "vitest";
import { EingabeFehler, KonfliktFehler, NichtAngemeldetFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";

const stand = vi.hoisted(() => ({ angemeldet: true, neuGeladen: 0 }));
vi.mock("next/cache", () => ({ revalidatePath: () => void stand.neuGeladen++ }));
vi.mock("@/server/access/akteur", () => ({
  verlangeAkteur: async (): Promise<Akteur> => {
    if (!stand.angemeldet) throw new NichtAngemeldetFehler();
    return { nutzer: { id: "n1", email: "a@example.com", name: null, rolle: "EDITOR" } };
  },
}));

import { fuehreAus, fuehreAusMitWert, oder404 } from "./aktion";

const wirft = (fehler: unknown) => () => Promise.reject(fehler);

afterEach(() => {
  stand.angemeldet = true;
  stand.neuGeladen = 0;
  vi.restoreAllMocks();
});

describe("fuehreAus", () => {
  it("ruft den Dienst mit dem Akteur auf und lädt die Seiten neu", async () => {
    const dienst = vi.fn<(akteur: Akteur) => Promise<void>>(async () => {});
    expect(await fuehreAus(dienst)).toEqual({ status: "ok" });
    expect(dienst.mock.calls[0][0].nutzer.id).toBe("n1");
    expect(stand.neuGeladen).toBe(1);
  });

  it("gibt das Ergebnis des Dienstes nur mit fuehreAusMitWert zurück", async () => {
    expect(await fuehreAus(async () => ({ geheim: 1 }))).toStrictEqual({ status: "ok" });
    expect(await fuehreAusMitWert(async () => ({ id: "x" }))).toEqual({ status: "ok", wert: { id: "x" } });
  });

  it("ohne Anmeldung läuft der Dienst nicht", async () => {
    stand.angemeldet = false;
    const dienst = vi.fn(async () => {});
    expect(await fuehreAus(dienst)).toEqual({ status: "fehler", meldung: "Nicht angemeldet." });
    expect(dienst).not.toHaveBeenCalled();
  });

  it("Feldfehler am Feld, fehlende Version als Meldung", async () => {
    expect(await fuehreAus(wirft(new EingabeFehler({ name: "Fehlt." })))).toEqual({
      status: "fehler",
      meldung: "Bitte die markierten Felder prüfen.",
      feldFehler: { name: "Fehlt." },
    });
    expect(await fuehreAus(wirft(new EingabeFehler({ baseVersion: "Neu laden." })))).toMatchObject({ meldung: "Neu laden.", feldFehler: {} });
  });

  it("Konflikt lädt neu, Regelfehler nicht, Unbekanntes verrät nichts", async () => {
    expect(await fuehreAus(wirft(new KonfliktFehler()))).toMatchObject({ status: "fehler", meldung: expect.stringMatching(/inzwischen geändert/) });
    expect(stand.neuGeladen).toBe(1);
    expect(await fuehreAus(wirft(new RegelFehler("In Gebrauch.")))).toEqual({ status: "fehler", meldung: "In Gebrauch." });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await fuehreAus(wirft(new Error("geheim")))).toEqual({ status: "fehler", meldung: "Das hat nicht geklappt. Bitte erneut versuchen." });
    expect(stand.neuGeladen).toBe(1);
  });
});

it("oder404: Unbekanntes führt zur 404-Seite, anderes bleibt Fehler", async () => {
  expect(await oder404(Promise.resolve(1))).toBe(1);
  await expect(oder404(Promise.reject(new NichtGefundenFehler()))).rejects.toThrow(/404/);
  await expect(oder404(Promise.reject(new RegelFehler("x")))).rejects.toThrow(RegelFehler);
});
