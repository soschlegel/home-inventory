import { expect, it } from "vitest";
import { leseLetzteOrte, mitNeuestem } from "./letzte-orte";

it("liest nur Ortsschlüssel und übersteht Unsinn im Speicher", () => {
  expect(leseLetzteOrte('["raum:a", 3, "x", null, "lagerort:b"]')).toEqual(["raum:a", "lagerort:b"]);
  for (const s of [null, "", "{", "{}", "7"]) expect(leseLetzteOrte(s)).toEqual([]);
});

it("der neueste steht vorn, ohne Dopplung und begrenzt", () => {
  expect(mitNeuestem(["raum:a", "raum:b"], "raum:b")).toEqual(["raum:b", "raum:a"]);
  expect(mitNeuestem(Array.from({ length: 8 }, (_, i) => `raum:${i}`), "raum:neu")).toHaveLength(8);
});
