// Prüft gegen die Ordner unter src/app/(app): Navigation ohne tote Links, Breite je Seite, Anmeldung auf jeder Seite.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { istAktiv, NAVIGATION, sichtbar, untereLeiste } from "./navigation";
import { SEITEN_KLASSE, seitenbreite, SEITENBREITEN } from "./seitenbreite";

const WURZEL = join(process.cwd(), "src", "app", "(app)");

/** Alle Seiten mit ihrem Ordner als Adresse, z. B. „/settings/lists“. */
const SEITEN = readdirSync(WURZEL, { recursive: true, encoding: "utf8" })
  .map((datei) => datei.replaceAll("\\", "/"))
  .filter((datei) => datei === "page.tsx" || datei.endsWith("/page.tsx"))
  .map((datei) => ({ adresse: `/${datei.replace(/\/?page\.tsx$/, "")}`, quelle: readFileSync(join(WURZEL, datei), "utf8") }));

/** Seiten ohne Menüpunkt: die Bausteine-Übersicht der Entwicklung. */
const OHNE_MENUE = ["/components"];

describe("Navigation", () => {
  it("führt nur auf Seiten, die es gibt", () => {
    const adressen = SEITEN.map((s) => s.adresse);
    for (const punkt of NAVIGATION) expect(adressen, punkt.titel).toContain(punkt.href);
  });

  it("jede Seite gehört zu genau einem Punkt", () => {
    for (const { adresse } of SEITEN.filter((s) => !OHNE_MENUE.includes(s.adresse))) {
      expect(NAVIGATION.filter((p) => istAktiv(p, adresse)), adresse).toHaveLength(1);
    }
  });

  it("untere Leiste: Suchen, Neu, Orte, Einkaufen; ohne Schreibrecht kein „Neu“", () => {
    expect(untereLeiste(sichtbar(true)).map((p) => p.titel)).toEqual(["Suchen", "Neu", "Orte", "Einkaufen"]);
    expect(untereLeiste(sichtbar(false)).map((p) => p.titel)).toEqual(["Suchen", "Orte", "Einkaufen"]);
  });

  it("Unterseiten zählen zum Punkt, ähnliche Namen nicht", () => {
    const orte = NAVIGATION.find((p) => p.href === "/locations")!;
    expect([istAktiv(orte, "/locations/x"), istAktiv(orte, "/rooms/x"), istAktiv(orte, "/locationsx")]).toEqual([true, true, false]);
  });
});

describe("Seiten", () => {
  it("jede Seite prüft die Anmeldung selbst (das Layout allein schützt ihren Inhalt nicht)", () => {
    for (const { adresse, quelle } of SEITEN) expect(quelle, adresse).toContain("await akteurFuerSeite()");
  });

  it("jede Seite hat genau eine Breitenstufe, und jede Stufe gehört zu einer Seite", () => {
    expect(Object.keys(SEITENBREITEN).sort()).toEqual(SEITEN.map((s) => s.adresse).sort());
    expect([seitenbreite("/locations/"), seitenbreite("/unknown")]).toEqual(["breit", "standard"]);
  });

  it("jede Klasse der Stufen steht in globals.css", () => {
    const css = readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8");
    for (const klasse of Object.values(SEITEN_KLASSE).flatMap((k) => k.split(" "))) expect(css).toContain(`.${klasse} {`);
  });
});
