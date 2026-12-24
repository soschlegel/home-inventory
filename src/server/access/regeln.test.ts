import { describe, expect, it } from "vitest";
import { VerbotenFehler } from "./fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "./pruefen";
import { darfLesen, darfSchreiben, darfVerwalten, hatMindestens, istRolle, ROLLEN, type Akteur, type Rolle } from "./regeln";

const akteur = (rolle: Rolle): Akteur => ({ nutzer: { id: "n1", email: "a@example.com", name: null, rolle } });

describe("Rollen", () => {
  it("sind aufsteigend VIEWER < EDITOR < ADMIN", () => {
    expect(ROLLEN).toEqual(["VIEWER", "EDITOR", "ADMIN"]);
    expect(hatMindestens("EDITOR", "VIEWER")).toBe(true);
    expect(hatMindestens("EDITOR", "EDITOR")).toBe(true);
    expect(hatMindestens("EDITOR", "ADMIN")).toBe(false);
  });

  it("istRolle erkennt nur gültige Rollen", () => {
    expect(istRolle("ADMIN")).toBe(true);
    for (const wert of ["admin", "OWNER", "", undefined, null, 1]) expect(istRolle(wert)).toBe(false);
  });
});

describe("Rechte je Rolle", () => {
  it.each([
    ["VIEWER", true, false, false],
    ["EDITOR", true, true, false],
    ["ADMIN", true, true, true],
  ] as const)("%s: lesen %s, schreiben %s, verwalten %s", (rolle, lesen, schreiben, verwalten) => {
    const a = akteur(rolle);
    expect([darfLesen(a), darfSchreiben(a), darfVerwalten(a)]).toEqual([lesen, schreiben, verwalten]);
    for (const [pruefe, erlaubt] of [
      [verlangeLesen, lesen],
      [verlangeSchreiben, schreiben],
      [verlangeVerwalten, verwalten],
    ] as const) {
      if (erlaubt) expect(() => pruefe(a)).not.toThrow();
      else expect(() => pruefe(a)).toThrow(VerbotenFehler);
    }
  });

  it("eine unbekannte Rolle darf nichts", () => {
    const a = akteur("GAST" as Rolle);
    expect([darfLesen(a), darfSchreiben(a), darfVerwalten(a)]).toEqual([false, false, false]);
  });
});
