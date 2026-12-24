import { describe, expect, it } from "vitest";
import { ablaufStand, alsDatum, alsTag, heuteInBerlin, tageBis, zeigeAblauf, zeigeTag } from "./datum";

it("heute ist der Tag in Berlin, im Winter und im Sommer", () => {
  expect(heuteInBerlin(new Date("2026-12-23T22:59:59Z"))).toBe("2026-12-23");
  expect(heuteInBerlin(new Date("2026-12-23T23:00:00Z"))).toBe("2026-12-24");
  expect(heuteInBerlin(new Date("2026-07-01T21:59:59Z"))).toBe("2026-07-01");
  expect(heuteInBerlin(new Date("2026-07-01T22:00:00Z"))).toBe("2026-07-02");
});

it("alsDatum nimmt nur echte Tage und lässt sich umkehren", () => {
  for (const t of ["2026-02-30", "2025-02-29", "24.12.2026", "2026-1-1", ""]) expect(alsDatum(t)).toBeNull();
  expect(alsTag(alsDatum("2024-02-29")!)).toBe("2024-02-29");
  expect(zeigeTag("2026-03-05")).toBe("05.03.2026");
});

it("tageBis zählt über die Zeitumstellung hinweg ganze Tage", () => {
  expect(tageBis("2026-03-30", "2026-03-28")).toBe(2);
  expect(tageBis("2026-12-23", "2026-12-24")).toBe(-1);
});

describe("ablaufStand", () => {
  const heute = "2026-12-24";
  it.each([
    ["2026-12-23", null, "abgelaufen"],
    ["2026-12-24", null, "bald"],
    ["2027-01-23", null, "bald"],
    ["2027-01-24", null, null],
    ["2026-12-24", 0, "bald"],
    ["2026-12-25", 0, null],
    ["2027-03-24", 90, "bald"],
  ] as const)("%s mit Vorwarnzeit %s: %s", (am, vorwarn, stand) => expect(ablaufStand(am, vorwarn, heute)).toBe(stand));

  it("in Worten", () => {
    expect(["2026-12-24", "2026-12-25", "2026-12-23", "2026-12-20", "2027-01-03", "2026-01-01", "2027-06-01"].map((t) => zeigeAblauf(t, heute))).toEqual([
      "läuft heute ab", "läuft morgen ab", "seit gestern abgelaufen", "seit 4 Tagen abgelaufen", "läuft in 10 Tagen ab", "abgelaufen am 01.01.2026", "läuft am 01.06.2027 ab",
    ]);
  });
});
