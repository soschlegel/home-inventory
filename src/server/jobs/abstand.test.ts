import { expect, it } from "vitest";
import { wartezeitNachVersuch } from "./abstand";

it("Abstände wachsen: 30 s, 2 min, 8 min, 32 min, höchstens 1 h", () => {
  expect([1, 2, 3, 4, 5, 9].map(wartezeitNachVersuch)).toEqual([30_000, 120_000, 480_000, 1_920_000, 3_600_000, 3_600_000]);
  expect(wartezeitNachVersuch(0)).toBe(30_000);
});
