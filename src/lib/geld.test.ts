import { expect, it } from "vitest";
import { centFuerEingabe, leseCent, zeigeCent } from "./geld";

it.each([
  ["12", 1200],
  ["12,5", 1250],
  ["12.50", 1250],
  ["1.234,50 €", 123450],
  ["1.234", 123400],
  ["0,07", 7],
])("%s → %i Cent", (eingabe, cent) => expect(leseCent(eingabe)).toBe(cent));

it("lehnt anderes ab", () => {
  for (const s of ["", "-1", "1,234", "zwölf", "12,345", "1.23.4"]) expect(leseCent(s)).toBeNull();
});

it("Anzeige und Eingabe", () => {
  expect([zeigeCent(123450), zeigeCent(5), zeigeCent(100000000)]).toEqual(["1.234,50\u00a0€", "0,05\u00a0€", "1.000.000,00\u00a0€"]);
  expect(leseCent(centFuerEingabe(129))).toBe(129);
});
