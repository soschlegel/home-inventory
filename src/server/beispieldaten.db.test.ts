import { describe, expect, it } from "vitest";
import { sichtFuer } from "@/lib/einkauf";
import { db } from "@/server/db";
import { nimmEinkaufZurueck } from "@/server/dienste/einkaeufe";
import { listeGegenstaende } from "@/server/dienste/gegenstaende";
import { ladeOrte } from "@/server/dienste/lagerorte";
import { ladeEinkaufsliste } from "@/server/dienste/einkaufsliste";
import { ladeStart } from "@/server/dienste/uebersicht";
import { akteur, hatTestDatenbank, mitFrischerDatenbank } from "@/server/test-hilfe";
import { darfBeispieldaten, spieleBeispieldatenEin } from "./beispieldaten";

it("nur gegen eine Datenbank auf _dev", () => {
  expect(darfBeispieldaten("postgresql://a:b@localhost:5435/inventar_dev")).toBe(true);
  expect(darfBeispieldaten("postgresql://a:b@localhost:5435/inventar_dev?schema=public")).toBe(true);
  for (const url of [undefined, "", "postgresql://a:b@h/inventar", "postgresql://a:b@h/inventar_test", "postgresql://a_dev:b@h/inventar", "postgresql://a:b@h/x?y=/z_dev_"]) {
    expect(darfBeispieldaten(url), url).toBe(false);
  }
});

describe.skipIf(!hatTestDatenbank)("Beispieldaten", () => {
  mitFrischerDatenbank();

  it("zweimal einspielen ergibt denselben Stand und lässt Eigenes stehen", async () => {
    const leser = akteur("VIEWER");
    const zahlen = await spieleBeispieldatenEin();
    const eigenes = await db.gegenstand.create({ data: { name: "Eigenes", einheitId: "einheit-stueck" } });
    const zaehle = async () => Promise.all([db.raum.count(), db.lagerort.count(), db.gegenstand.count(), db.exemplar.count(), db.verleih.count(), db.user.count(), db.artikelgruppe.count(), db.geschaeft.count(), db.einkauf.count(), db.einkaufszeile.count(), db.einkaufsposten.count()]);
    const vorher = await zaehle();
    await db.exemplar.updateMany({ data: { menge: 99 } });
    expect(await spieleBeispieldatenEin()).toEqual(zahlen);
    expect(await zaehle()).toEqual(vorher);
    expect(vorher.slice(0, 5)).toEqual([zahlen.raeume, zahlen.lagerorte, zahlen.gegenstaende + 1, zahlen.exemplare, 2]);
    await db.gegenstand.delete({ where: { id: eigenes.id } });

    // Von allem etwas, damit keine Ansicht leer bleibt
    expect(Math.max(...(await ladeOrte(leser)).orte.map((o) => o.tiefe))).toBe(4);
    const start = await ladeStart(leser);
    expect(start.ablauf.eintraege.some((e) => e.ablauf?.stand === "abgelaufen")).toBe(true);
    expect(start.ablauf.gesamt).toBeGreaterThan(5);
    expect(vorher.slice(6)).toEqual([4, 4, 1, 4, 2]);
    const { eintraege, geschaefte } = await ladeEinkaufsliste(leser);
    const { abschnitte, woanders } = sichtFuer(eintraege, geschaefte.find((g) => g.name === "Lidl")!.id);
    for (const art of ["hier", "auch", "frei", "ohne"] as const) expect(abschnitte[art].length, art).toBeGreaterThan(0);
    expect(woanders).toBeGreaterThan(0);
    expect((await listeGegenstaende(leser, { ort: "ohne" })).gesamt).toBe(3);
    // Erzeugt alle Beispielfotos neu; auf einem ausgelasteten Rechner reichen die üblichen 5 Sekunden dafür nicht.
  }, 30_000);

  it("auf altem Beispielstand mit Eigenem: nichts doppelt, Eigenes bleibt", async () => {
    // Stand bis 2.2, dazu selbst angelegte Einträge gleichen Namens
    await db.artikelgruppe.createMany({
      data: [{ id: "bsp-gruppe-werkzeug", name: "Werkzeug" }, { id: "bsp-gruppe-leuchtmittel", name: "Leuchtmittel" }, { id: "eigen-milch", name: "milch", mindestbestand: 2 }],
    });
    await db.gegenstand.create({ data: { id: "bsp-ding-milch-3-5", name: "Milch 3,5 %", einheitId: "einheit-l" } });
    await db.gegenstand.create({ data: { name: "Eigene Säge", einheitId: "einheit-stueck", gruppeId: "bsp-gruppe-werkzeug" } });
    await db.geschaeft.create({ data: { id: "eigen-lidl", name: "LIDL" } });
    await spieleBeispieldatenEin();
    await spieleBeispieldatenEin();
    expect((await db.artikelgruppe.findMany({ orderBy: { name: "asc" } })).map((g) => g.name).sort()).toEqual(["Batterien AA", "Nudeln", "Tomatenkonserven", "Werkzeug", "milch"]);
    expect(await db.geschaeft.findMany({ where: { name: { equals: "lidl", mode: "insensitive" } }, select: { id: true, name: true } })).toEqual([{ id: "eigen-lidl", name: "LIDL" }]);
    expect(await db.gegenstand.findMany({ where: { name: { startsWith: "Milch" } }, orderBy: { name: "asc" }, select: { name: true, gruppeId: true } })).toEqual([{ name: "Milch A", gruppeId: "eigen-milch" }, { name: "Milch B", gruppeId: "eigen-milch" }]);
  }, 30_000);

  it("der Beispiel-Einkauf lässt sich zurücknehmen", async () => {
    await spieleBeispieldatenEin();
    await nimmEinkaufZurueck(akteur("EDITOR"), "bsp-einkauf-1");
    expect((await db.exemplar.findUniqueOrThrow({ where: { id: "bsp-ding-kidneybohnen-1" } })).menge.toFixed()).toBe("2");
  }, 30_000);
});
