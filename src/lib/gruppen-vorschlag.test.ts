import { expect, it } from "vitest";
import { schlageGruppenVor } from "./gruppen-vorschlag";

const gruppen = ["Milch", "Vollmilch", "Batterien AA", "Batterien AAA", "Nudeln", "Öl", "Käse"].map((name) => ({ name }));
const vorschlag = (name: string) => schlageGruppenVor(name, gruppen).map((g) => g.name);

it("schlägt Gruppen aus dem Namen vor, die genauesten zuerst", () => {
  expect(vorschlag("Milch A")).toEqual(["Milch"]);
  expect(vorschlag("Vollmilch 3,5 %")).toEqual(["Vollmilch", "Milch"]);
  expect(vorschlag("Batterien AA Varta")).toEqual(["Batterien AA"]);
  expect(vorschlag("Nudel Penne")).toEqual(["Nudeln"]);
  expect(vorschlag("Bergkaese")).toEqual(["Käse"]);
  for (const nichts of ["", "  ", "Milchreis", "Kohl", "Batterien"]) expect(vorschlag(nichts), nichts).toEqual([]);
});
