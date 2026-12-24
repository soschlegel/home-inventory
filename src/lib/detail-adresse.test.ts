import { expect, it } from "vitest";
import { mitDetail } from "./detail-adresse";

it("setzt, wechselt und entfernt den Eintrag, Filter bleiben", () => {
  expect(mitDetail("/locations", "", "a1")).toBe("/locations?detail=a1");
  expect(mitDetail("/locations", "group=x&detail=a1", "b2")).toBe("/locations?group=x&detail=b2");
  expect(mitDetail("/locations", "group=x&detail=a1", null)).toBe("/locations?group=x");
  expect(mitDetail("/locations", "detail=a1", null)).toBe("/locations");
});
