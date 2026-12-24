import { describe, expect, it } from "vitest";
import { addiere, einheitZu, istSpeicherbar, leseMenge, mengeFuerEingabe, subtrahiere, vergleiche, zeigeMenge, zeigeZahl } from "./menge";

describe("leseMenge", () => {
  it.each([
    ["3", "3"],
    [" 2,5 ", "2.5"],
    ["2.5", "2.5"],
    ["0", "0"],
    ["007", "7"],
    ["1,250", "1.25"],
    ["3,", "3"],
    ["999999999,999", "999999999.999"],
  ])("%s → %s", (eingabe, menge) => expect(leseMenge(eingabe)).toBe(menge));

  it.each(["", "-1", "1,2345", "1.234,5", "abc", "1 000", ",5", "1e3", "1000000000", "Infinity"])("lehnt „%s“ ab", (eingabe) => {
    expect(leseMenge(eingabe)).toBeNull();
  });
});

describe("Rechnen", () => {
  it("ist genau, wo Gleitkomma es nicht ist", () => {
    expect(addiere("0.1", "0.2")).toBe("0.3");
    expect(subtrahiere("1", "0.9")).toBe("0.1");
    expect(addiere("999999999.998", "0.001")).toBe("999999999.999");
    expect(subtrahiere("0.5", "1")).toBe("-0.5");
  });

  it("vergleicht nach Wert, nicht nach Text", () => {
    expect([vergleiche("10", "9"), vergleiche("1.50", "1.5"), vergleiche("0.001", "0.01")]).toEqual([1, 0, -1]);
  });

  it("kennt die Grenzen der Datenbank", () => {
    expect([istSpeicherbar("0"), istSpeicherbar("999999999.999"), istSpeicherbar("1000000000"), istSpeicherbar("-0.001")]).toEqual([true, true, false, false]);
  });
});

describe("Anzeige", () => {
  const dose = { name: "Dose", mehrzahl: "Dosen" };
  it("deutsch, ohne überflüssige Nullen, große Zahlen mit schmalem Leerzeichen", () => {
    expect(["2.500", "3.000", "1500", "12500", "1234567.5"].map(zeigeZahl)).toEqual(["2,5", "3", "1500", "12\u202f500", "1\u202f234\u202f567,5"]);
    expect(mengeFuerEingabe("12500.50")).toBe("12500,5");
  });

  it("Einheit in Ein- und Mehrzahl", () => {
    expect(["1", "1.000", "0", "2", "0.5"].map((m) => einheitZu(m, dose))).toEqual(["Dose", "Dose", "Dosen", "Dosen", "Dosen"]);
    expect(zeigeMenge("2.5", { name: "kg", mehrzahl: null })).toBe("2,5\u00a0kg");
    expect(zeigeMenge("4", null)).toBe("4");
  });

  it("was angezeigt wird, lässt sich wieder eingeben", () => {
    for (const m of ["0.001", "2.5", "1500", "999999999.999"]) expect(leseMenge(mengeFuerEingabe(m))).toBe(m);
  });
});
