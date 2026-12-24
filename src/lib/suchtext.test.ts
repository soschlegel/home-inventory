import { expect, it } from "vitest";
import { passt, rang, suchWoerter } from "./suchtext";

it("Umlaute, Akzente und Groß/Klein zählen nicht", () => {
  for (const s of ["Säge", "saege", "SAGE", "sa\u0308ge"]) expect(passt("Kreissäge", suchWoerter(s)), s).toBe(true);
  expect(passt("Straße", ["strasse"])).toBe(true);
  expect(passt("Creme brûlée", ["brulee"])).toBe(true);
  // „ue“ in gewöhnlichen Wörtern bleibt, was es ist.
  expect(passt("Feuerzeug", ["erzeug"])).toBe(true);
});

it("jedes Wort muss vorkommen, Sonderzeichen wörtlich", () => {
  expect(passt("Keller Regal Bohrer", suchWoerter("bohrer keller"))).toBe(true);
  expect(passt("Keller Regal", suchWoerter("bohrer keller"))).toBe(false);
  expect(passt("Rabatt 100", ["%"])).toBe(false);
});

it("der Pfeil aus einem kopierten Pfad ist kein Wort", () => {
  expect(suchWoerter("  Keller › Regal 2 ")).toEqual(["Keller", "Regal", "2"]);
  expect(suchWoerter(" › ")).toEqual([]);
});

it("ganze Wörter stehen vor Wortanfängen, diese vor Teilen", () => {
  const sortiert = (texte: string[], suche: string) => texte.toSorted((a, b) => rang(b, suchWoerter(suche)) - rang(a, suchWoerter(suche)));
  expect(sortiert(["Gruppe 128", "Gruppe 280", "Gruppe 28"], "gruppe 28")).toEqual(["Gruppe 28", "Gruppe 280", "Gruppe 128"]);
  expect(sortiert(["Vollmilch", "Bio Milch", "Milch"], "milch")).toEqual(["Milch", "Bio Milch", "Vollmilch"]);
  expect(sortiert(["Rapsöl", "Öl"], "ol")).toEqual(["Öl", "Rapsöl"]);
});
