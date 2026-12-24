// Adressen sind englisch, alles andere deutsch: Jeder Ordner unter src/app steht hier, und Links führen nur auf solche Ordner.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const ERLAUBT = [
  ...["access", "attachments", "components", "edit", "history", "items", "lists", "locations", "login", "new", "rooms", "settings", "shopping"],
  ...["api", "auth", "callback", "file", "health", "internal", "placeable", "preview", "search", "shopping-list", "shopping-search", "similar"],
  ...["(app)", "(auth)", "[id]", "[provider]"],
];
/** Ordner ohne Adresse */
const OHNE_ADRESSE = ["schriften"];
const SRC = join(process.cwd(), "src");

it("jeder Ordner unter src/app hat einen erlaubten englischen Namen", () => {
  const ordner = readdirSync(join(SRC, "app"), { recursive: true, withFileTypes: true }).filter((e) => e.isDirectory() && !OHNE_ADRESSE.includes(e.name));
  expect([...new Set(ordner.map((e) => e.name))].filter((name) => !ERLAUBT.includes(name))).toEqual([]);
});

it("Links und Weiterleitungen beginnen mit einem dieser Ordner", () => {
  const quellen = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((d) => /\.tsx?$/.test(d) && !d.includes(".test."));
  const ziele = quellen.flatMap((d) => [...readFileSync(join(SRC, d), "utf8").matchAll(/(?:href|danach|push|replace|redirect|return|Path)(?:=|: |\(| )[{"'`]*\/([a-z][a-z-]*)/g)].map((t) => t[1]));
  expect(ziele.length).toBeGreaterThan(30);
  expect([...new Set(ziele)].filter((z) => !ERLAUBT.includes(z))).toEqual([]);
});
