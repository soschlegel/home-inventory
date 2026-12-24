// Sucht Wege in die App ohne Zulassungsprüfung: jede Route, jede Server Action. Die Seiten prüft src/components/rahmen/seiten.test.ts.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { brauchtAnmeldung } from "@/lib/kopfzeilen";

const DATEIEN = readdirSync(join(process.cwd(), "src"), { recursive: true, encoding: "utf8" })
  .map((d) => d.replaceAll("\\", "/"))
  .filter((d) => /\.tsx?$/.test(d) && !d.startsWith("generated/"))
  .map((datei) => ({ datei, quelle: readFileSync(join(process.cwd(), "src", datei), "utf8") }));

/** Bewusst ohne Zulassung erreichbar */
const OFFENE_ROUTEN = ["app/api/auth/callback/[provider]/route.ts", "app/api/health/route.ts"];
const OFFENE_AKTIONEN = ["mitAnbieterAnmelden", "testAnmelden", "abmelden"];

describe("Routen", () => {
  const routen = DATEIEN.filter(({ datei }) => /(^|\/)route\.tsx?$/.test(datei));

  it.each(routen.filter(({ datei }) => !OFFENE_ROUTEN.includes(datei)))("$datei prüft die Sitzung", ({ quelle }) => {
    expect(quelle).toContain("await verlangeAkteur()");
  });

  it("offen sind nur die genannten, und src/proxy.ts lässt außer ihnen keine durch", () => {
    expect(routen.map((r) => r.datei)).toEqual(expect.arrayContaining(OFFENE_ROUTEN));
    for (const { datei } of routen) {
      const pfad = `/${datei.replace(/^app\//, "").replace(/\/route\.tsx?$/, "").replace("[provider]", "google").replace(/\[\w+\]/g, "x")}`;
      expect(brauchtAnmeldung(pfad), pfad).toBe(!OFFENE_ROUTEN.includes(datei));
    }
  });
});

describe("Server Actions", () => {
  // Eine Funktion mit "use server" im Rumpf wäre ein eigener Endpunkt, den dieser Test nicht sähe.
  it("stehen nur in Dateien mit „use server“ in der ersten Zeile", () => {
    const eingebettet = DATEIEN.filter(({ datei, quelle }) => !datei.endsWith(".test.ts") && /^\s+["']use server["']/m.test(quelle));
    expect(eingebettet.map((d) => d.datei)).toEqual([]);
  });

  const aktionen = DATEIEN.filter(({ quelle }) => /^["']use server["']/.test(quelle)).flatMap(({ datei, quelle }) =>
    quelle.split(/^export /m).slice(1).map((text) => ({ datei, name: /^async function (\w+)/.exec(text)?.[1] ?? text.slice(0, 40), text })),
  );

  it("es werden welche gefunden", () => expect(aktionen.length).toBeGreaterThan(30));

  // Als erste Anweisung: Was davor steht, liefe ohne Anmeldung und ohne Fehlerbehandlung.
  it.each(aktionen.filter((a) => !OFFENE_AKTIONEN.includes(a.name)))("$name in $datei läuft ganz über fuehreAus", ({ text }) => {
    expect(text).toMatch(/^async function .*\{\n {2}return fuehreAus(MitWert)?\(/);
  });
});

it("Hilfen der Tests, auch der Schein-Anbieter, kommen nicht in die App", () => {
  for (const { datei, quelle } of DATEIEN.filter((d) => !/\.test\.ts$|^server\/test-/.test(d.datei))) {
    expect(quelle, datei).not.toMatch(/server\/test-|\.\/test-(schein|hilfe|dateien|einrichtung)/);
  }
});
