import { describe, expect, it } from "vitest";
import { z } from "zod";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";

describe("pruefe", () => {
  const schema = z.object({ name: z.string().trim().min(1, "Bitte einen Namen angeben.").max(5, "Zu lang."), menge: z.number("Bitte eine Zahl.") });

  it("liefert die bereinigte Eingabe", () => {
    expect(pruefe(schema, { name: " Säge ", menge: 2 })).toEqual({ name: "Säge", menge: 2 });
  });

  it("wirft mit einer Meldung je Feld", () => {
    try {
      pruefe(schema, { name: "" });
      expect.unreachable();
    } catch (fehler) {
      expect(fehler).toBeInstanceOf(EingabeFehler);
      expect((fehler as EingabeFehler).feldFehler).toEqual({ name: "Bitte einen Namen angeben.", menge: "Bitte eine Zahl." });
    }
  });
});

describe("pruefeVersion", () => {
  it("nimmt Zahl und Text, lehnt alles andere ab", () => {
    expect(pruefeVersion(3)).toBe(3);
    expect(pruefeVersion("3")).toBe(3);
    for (const wert of ["", "x", 0, -1, 1.5, null, undefined]) expect(() => pruefeVersion(wert)).toThrow(EingabeFehler);
  });
});

describe("pruefeAktualisiert", () => {
  it("unterscheidet Konflikt und fehlenden Eintrag", async () => {
    await expect(pruefeAktualisiert(1, async () => null, "Raum fehlt.")).resolves.toBeUndefined();
    await expect(pruefeAktualisiert(0, async () => ({ id: "r" }), "Raum fehlt.")).rejects.toThrow(KonfliktFehler);
    await expect(pruefeAktualisiert(0, async () => null, "Raum fehlt.")).rejects.toThrow(NichtGefundenFehler);
  });
});

describe("pruefeLoeschbar", () => {
  it("nennt, was noch daran hängt", () => {
    expect(() => pruefeLoeschbar("Der Raum", [[0, "Lagerort", "Lagerorte"]])).not.toThrow();
    expect(() => pruefeLoeschbar("Der Raum", [[2, "Lagerort", "Lagerorte"], [1, "Exemplar", "Exemplare"]])).toThrow(
      "Der Raum kann nicht gelöscht werden: Es hängen noch 2 Lagerorte und 1 Exemplar daran.",
    );
    expect(() => pruefeLoeschbar("Die Einheit", [[0, "Gruppe", "Gruppen"], [1, "Gegenstand", "Gegenstände"]])).toThrow(
      "Es hängt noch 1 Gegenstand daran.",
    );
    expect(() => pruefeLoeschbar("Die Einheit", [[3, "Gegenstand", "Gegenstände"]])).toThrow(RegelFehler);
  });
});
