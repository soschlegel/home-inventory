import { expect, it } from "vitest";
import { anmeldeAdresse, sicheresZiel } from "./rueckweg";

it("sicheresZiel: Pfade der App bleiben samt Suche erhalten", () => {
  for (const ziel of ["/", "/locations", "/items?location=room%3Ax&page=2", "/items/abc"]) expect(sicheresZiel(ziel)).toBe(ziel);
});

it("sicheresZiel: alles andere führt zur Startseite", () => {
  const boese = ["https://boese.example", "//boese.example", "/\\boese.example", "\\\\boese.example", "/\t/boese.example", "/.//boese.example", "/locations/..//boese.example", "javascript:alert(1)"];
  for (const ziel of [...boese, "orte", "", " /locations", "/api/attachments/x/file", "/api", `/${"x".repeat(2000)}`, null, undefined, ["/locations"], 5]) {
    expect(sicheresZiel(ziel), String(ziel).slice(0, 60)).toBe("/");
  }
});

it("anmeldeAdresse nennt das Ziel nur, wenn es eines gibt", () => {
  expect(anmeldeAdresse("/")).toBe("/login");
  expect(anmeldeAdresse(null, { reason: "expired" })).toBe("/login?reason=expired");
  expect(anmeldeAdresse("/locations?a=1&b=2")).toBe("/login?returnTo=%2Flocations%3Fa%3D1%26b%3D2");
  expect(anmeldeAdresse("//boese.example")).toBe("/login");
});
