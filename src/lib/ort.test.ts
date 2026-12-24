import { expect, it } from "vitest";
import { findeOrt, KEIN_ORT, leseOrt, leseOrtParameter, ortAdresse, ortParameter, unterbaum, type OrtDaten, type OrtEintrag } from "./ort";

const ort = (schluessel: string, eltern: string | null): OrtEintrag => ({
  schluessel, art: eltern ? "lagerort" : "raum", id: schluessel.split(":")[1], name: schluessel, pfad: [schluessel], tiefe: 0, eltern,
  standortId: "s", symbol: null, farbe: null, artName: null, direkt: 0, gesamt: 0,
});
const orte = [ort("raum:k", null), ort("lagerort:a", "raum:k"), ort("lagerort:b", "lagerort:a"), ort("lagerort:c", "raum:k"), ort("raum:g", null)];

it("leseOrt trennt am ersten Doppelpunkt und lehnt Unbekanntes ab", () => {
  expect(leseOrt("lagerort:a:b")).toEqual({ art: "lagerort", id: "a:b" });
  for (const s of ["", "raum:", "raum", "keller:x", ":x", "constructor:x"]) expect(leseOrt(s)).toBeNull();
});

it("ortAdresse", () => {
  expect(["raum:r", "lagerort:l", "person:p", ""].map(ortAdresse)).toEqual(["/rooms/r", "/locations/l", "/items?location=person%3Ap", "/items?location=none"]);
});

it("Orte stehen in der Adresse englisch und kommen unverändert zurück", () => {
  expect(["raum:r", "lagerort:a:b", "person:p", ""].map(ortParameter)).toEqual(["room:r", "location:a:b", "person:p", "none"]);
  for (const s of ["raum:r", "lagerort:a:b", "person:p", ""]) expect(leseOrtParameter(ortParameter(s))).toBe(s);
  for (const w of ["", "room:", "raum:r", "constructor:x"]) expect(leseOrtParameter(w)).toBeNull();
});

it("unterbaum enthält den Ort und alles darin", () => {
  expect([...unterbaum(orte, "lagerort:a")]).toEqual(["lagerort:a", "lagerort:b"]);
  expect(unterbaum(orte, "raum:k").size).toBe(4);
});

it("findeOrt kennt Orte, Personen und „kein Ort“; Unbekanntes ist null", () => {
  const daten: OrtDaten = { orte, personen: [{ id: "p", name: "Anna" }], standorte: [], arten: [] };
  expect(findeOrt(daten, "")).toBe(KEIN_ORT);
  expect(findeOrt(daten, "person:p")?.pfad).toEqual(["bei Anna"]);
  expect(findeOrt(daten, "lagerort:b")?.schluessel).toBe("lagerort:b");
  expect(findeOrt(daten, "lagerort:weg")).toBeNull();
});
