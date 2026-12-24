// Rechnet den Kontrast der Farben aus globals.css nach (WCAG 2: relative Leuchtdichte), in Hell und Dunkel.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FARBEN } from "@/lib/farben";

const css = readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8");

type Farben = Record<string, string>;

/** Variablen des ersten Blocks mit diesem Selektor. */
function variablen(selektor: string): Farben {
  const block = css.slice(css.indexOf(`\n${selektor} {`)).split("\n}")[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (oklch\([^)]+\));/g)].map(([, name, wert]) => [name, wert]));
}

/** oklch → lineares sRGB (Björn Ottosson, https://bottosson.github.io/posts/oklab/). */
function linear(oklch: string): number[] {
  const [L, C, h] = oklch.slice(6, -1).split(" ").map(Number);
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function leuchtdichte(oklch: string): number {
  const [r, g, b] = linear(oklch).map((x) => Math.min(1, Math.max(0, x)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function kontrast(a: string, b: string): number {
  const [hell, dunkel] = [leuchtdichte(a), leuchtdichte(b)].sort((x, y) => y - x);
  return (hell + 0.05) / (dunkel + 0.05);
}

const FLAECHEN = ["grund", "flaeche", "flaeche-2"];

/** [Text, Flächen, auf denen er vorkommt] */
const TEXT_AUF: [string, string[]][] = [
  ["text", [...FLAECHEN, "akzent-weich"]],
  ["gedaempft", [...FLAECHEN, "akzent-weich", "warnung-weich"]],
  ["akzent", FLAECHEN],
  ["akzent-text", ["akzent", "akzent-hover"]],
  ["akzent-weich-text", ["akzent-weich"]],
  ["fehler", [...FLAECHEN, "fehler-weich"]],
  ["fehler-text", ["fehler"]],
  ["erfolg", [...FLAECHEN, "erfolg-weich"]],
  ["warnung", [...FLAECHEN, "warnung-weich"]],
  ...FARBEN.map(({ name }): [string, string[]] => [`farbe-${name}`, ["grund", "flaeche", `farbe-${name}-weich`]]),
];

it("rechnet richtig: Schwarz auf Weiß 21:1, #767676 auf Weiß 4,54:1", () => {
  expect(kontrast("oklch(0 0 0)", "oklch(1 0 0)")).toBeCloseTo(21, 1);
  // #767676 = linear 0,1812
  expect(kontrast(`oklch(${Math.cbrt(0.1812)} 0 0)`, "oklch(1 0 0)")).toBeCloseTo(4.54, 1);
});

describe.each([":root", ".dark"])("Farben %s", (selektor) => {
  const farben = variablen(selektor);

  it("Text mindestens 4,5:1 auf jeder Fläche", () => {
    for (const [text, flaechen] of TEXT_AUF) {
      for (const flaeche of flaechen) {
        expect(kontrast(farben[text], farben[flaeche]), `${text} auf ${flaeche}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("Feldrand und Fokusrahmen mindestens 3:1", () => {
    for (const flaeche of ["grund", "flaeche"]) {
      expect(kontrast(farben.feldrand, farben[flaeche]), flaeche).toBeGreaterThanOrEqual(3);
      expect(kontrast(farben.akzent, farben[flaeche]), flaeche).toBeGreaterThanOrEqual(3);
    }
  });

  it("alle Farben liegen in sRGB (sonst zeigt der Browser andere als hier gerechnet)", () => {
    for (const [name, wert] of Object.entries(farben)) {
      for (const kanal of linear(wert)) {
        expect(kanal, name).toBeGreaterThan(-0.005);
        expect(kanal, name).toBeLessThan(1.005);
      }
    }
  });
});

it("Hell und Dunkel haben dieselben Farben, jede ist als Klasse verfügbar", () => {
  const namen = Object.keys(variablen(":root"));
  expect(Object.keys(variablen(".dark"))).toEqual(namen);
  for (const name of namen) expect(css).toContain(`--color-${name}: var(--${name});`);
});
