import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { mitUmlautPaar, ohneUmlaut } from "@/lib/suchtext";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { akteur, hatTestDatenbank, legeNutzerAn, mitFrischerDatenbank } from "@/server/test-hilfe";
import { bucheAus, bucheMenge, legeExemplarAn } from "./exemplare";
import { aktualisiereGegenstand, erfasseGegenstand, findeAehnliche, ladeFormularListen, ladeGegenstand, listeGegenstaende, loescheGegenstand } from "./gegenstaende";
import { leseFehlbestaende } from "./intern/bestand";
import { sqlOhneUmlaut, sqlUmlautPaar } from "./intern/suche";
import { legeLagerortAn } from "./lagerorte";
import { aktualisiereEinheit, aktualisiereGruppe, legeArtAn, legeEinheitAn, legeGruppeAn, loescheArt, loescheEinheit, loescheGruppe } from "./listen";
import { legeRaumAn } from "./raeume";
import { ladeStart, suche, sucheAblegbare } from "./uebersicht";

const editor = akteur("EDITOR");
const admin = akteur("ADMIN");
const erfasse = (name: string, mehr: Record<string, string> = {}) =>
  erfasseGegenstand(editor, { name, einheitId: "einheit-stueck", menge: "1", ort: "", ...mehr });
const namen = async (...filter: Parameters<typeof listeGegenstaende> extends [unknown, ...infer R] ? R : never) =>
  (await listeGegenstaende(editor, ...filter)).eintraege.map((e) => e.name);

describe.skipIf(!hatTestDatenbank)("Gegenstände", () => {
  mitFrischerDatenbank();
  afterEach(() => void vi.useRealTimers());

  it("erfassen: Pflicht sind nur Name, Einheit, Menge und die Angabe zum Ort", async () => {
    const { id } = await erfasse("  Hammer ");
    expect(await ladeGegenstand(editor, id)).toMatchObject({ name: "Hammer", bestand: "1", exemplare: [{ menge: "1", ort: { schluessel: "" } }] });
    await expect(erfasse(" ")).rejects.toMatchObject({ feldFehler: { name: "Bitte einen Namen angeben." } });
    await expect(erfasse("X", { menge: "drei" })).rejects.toThrow(EingabeFehler);
    // Unbekannter Ort: nichts bleibt halb gespeichert.
    await expect(erfasse("X", { ort: "raum:weg" })).rejects.toThrow(RegelFehler);
    await expect(erfasse("X", { gruppeId: "weg" })).rejects.toThrow(RegelFehler);
    expect(await db.gegenstand.count()).toBe(1);
  });

  it("Löschen mit vorhandenen Exemplaren nur mit deren genauer Anzahl", async () => {
    const { id, exemplarId } = await erfasse("Hammer");
    await legeExemplarAn(editor, id, { menge: "2", ort: "" });
    await expect(loescheGegenstand(admin, id)).rejects.toThrow("Es sind noch 2 Exemplare vorhanden.");
    for (const falsch of ["1", "3", "ja", null]) await expect(loescheGegenstand(admin, id, falsch)).rejects.toThrow(RegelFehler);
    await bucheAus(editor, exemplarId, 1);
    await expect(loescheGegenstand(admin, id, "2")).rejects.toThrow("Es ist noch 1 Exemplar vorhanden.");
    await loescheGegenstand(admin, id, "1");
    expect([await db.gegenstand.count(), await db.exemplar.count()]).toEqual([0, 0]);
    await expect(ladeGegenstand(editor, id)).rejects.toThrow(NichtGefundenFehler);
  });

  it("Löschen: ohne vorhandene Exemplare ohne Rückfrage, verliehen gar nicht", async () => {
    const a = await erfasse("Hammer");
    await bucheAus(editor, a.exemplarId, 1);
    await loescheGegenstand(admin, a.id);
    const b = await erfasse("Zange");
    await db.verleih.create({ data: { exemplarId: b.exemplarId, an: "Ben", verliehenAm: new Date("2026-12-01") } });
    await expect(loescheGegenstand(admin, b.id, "1")).rejects.toThrow("Verliehen an Ben");
  });

  it("Löschen und gleichzeitiges Anlegen: kein Exemplar verschwindet unbestätigt", async () => {
    for (let runde = 0; runde < 6; runde++) {
      const { id } = await erfasse(`Ding ${runde}`);
      const [anlegen, loeschen] = await Promise.allSettled([legeExemplarAn(editor, id, { menge: "1", ort: "" }), loescheGegenstand(admin, id, "1")]);
      expect([anlegen.status, loeschen.status].sort()).toEqual(["fulfilled", "rejected"]);
    }
  });

  describe("Mindestbestand", () => {
    const fehlt = async () => (await leseFehlbestaende(db)).map((f) => [f.art, f.name, f.bestand, f.mindestbestand, f.fehlt]);

    it("eigener Mindestbestand; genau erreicht ist genug, Ausgebuchtes zählt nicht", async () => {
      const { id, exemplarId } = await erfasse("Mehl", { menge: "2", mindestbestand: "2,5" });
      expect(await fehlt()).toEqual([["gegenstand", "Mehl", "2", "2.5", "0.5"]]);
      await bucheMenge(editor, exemplarId, "0.5");
      expect(await fehlt()).toEqual([]);
      await legeExemplarAn(editor, id, { menge: "9", ort: "" });
      await bucheAus(editor, exemplarId, 2);
      expect(await fehlt()).toEqual([]);
    });

    it("in einer Gruppe zählt die Summe, der eigene gilt zusätzlich", async () => {
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "Tomaten", mindestbestand: "6" });
      const a = await erfasse("Tomaten Mutti", { gruppeId, menge: "3", einheitId: "einheit-dose" });
      const b = await erfasse("Tomaten Bio", { gruppeId, menge: "3", einheitId: "einheit-dose" });
      expect(await fehlt()).toEqual([]);
      await bucheMenge(editor, a.exemplarId, "-1");
      expect(await fehlt()).toEqual([["gruppe", "Tomaten", "5", "6", "1"]]);
      expect(await namen({ hinweis: "nachkaufen" })).toEqual(["Tomaten Bio", "Tomaten Mutti"]);
      await aktualisiereGegenstand(editor, b.id, 1, { name: "Tomaten Bio", einheitId: "einheit-dose", mindestbestand: "4" });
      expect(await fehlt()).toEqual([["gruppe", "Tomaten", "5", "6", "1"], ["gegenstand", "Tomaten Bio", "3", "4", "1"]]);
      expect((await ladeGegenstand(editor, b.id)).fehlbestaende.map((f) => f.art).sort()).toEqual(["gegenstand", "gruppe"]);
      expect((await ladeGegenstand(editor, a.id)).fehlbestaende.map((f) => f.art)).toEqual(["gruppe"]);
    });

    it("eine Gruppe ohne Gegenstände fehlt ganz", async () => {
      await legeGruppeAn(editor, { name: "Kerzen", mindestbestand: "4" });
      expect(await fehlt()).toEqual([["gruppe", "Kerzen", "0", "4", "4"]]);
    });

    it("verschiedene Einheiten in einer Gruppe mit Mindestbestand gehen auf keinem Weg", async () => {
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "Mehl", mindestbestand: "" });
      const kg = await erfasse("Mehl 405", { gruppeId, einheitId: "einheit-kg" });
      const packung = await erfasse("Mehl 550", { gruppeId, einheitId: "einheit-packung" });
      await expect(aktualisiereGruppe(editor, gruppeId, 1, { name: "Mehl", mindestbestand: "2" })).rejects.toMatchObject({ feldFehler: { mindestbestand: expect.stringMatching(/Packung und kg|kg und Packung/) } });
      await aktualisiereGegenstand(editor, packung.id, 1, { name: "Mehl 550", einheitId: "einheit-kg" });
      await aktualisiereGruppe(editor, gruppeId, 1, { name: "Mehl", mindestbestand: "2" });
      await expect(erfasse("Mehl 1050", { gruppeId })).rejects.toMatchObject({ feldFehler: { gruppeId: expect.any(String) } });
      await expect(aktualisiereGegenstand(editor, kg.id, 1, { name: "Mehl 405", einheitId: "einheit-g" })).rejects.toThrow(EingabeFehler);
      const fremd = await erfasse("Roggenmehl");
      await expect(aktualisiereGegenstand(editor, fremd.id, 1, { name: "Roggenmehl", einheitId: "einheit-stueck", gruppeId })).rejects.toThrow(EingabeFehler);
    });

    it("auch gleichzeitig nicht", async () => {
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "Öl", mindestbestand: "2" });
      const ergebnisse = await Promise.allSettled([erfasse("Öl A", { gruppeId, einheitId: "einheit-l" }), erfasse("Öl B", { gruppeId, einheitId: "einheit-flasche" })]);
      expect(ergebnisse.map((e) => e.status).sort()).toEqual(["fulfilled", "rejected"]);
    });
  });

  describe("Ablauf", () => {
    // 23.12., 23:30 Uhr UTC ist in Berlin schon der 24.12.
    const NACHTS = new Date("2026-12-23T23:30:00Z");
    beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: NACHTS }));

    it("Vorwarnzeit und Tagesrand nach Berliner Kalender", async () => {
      for (const [name, ablaufAm, ablaufVorwarnTage] of [
        ["gestern", "2026-12-23", ""], ["heute", "2026-12-24", "0"], ["morgen, ohne Vorwarnung", "2026-12-25", "0"],
        ["in 30 Tagen", "2027-01-23", ""], ["in 31 Tagen", "2027-01-24", ""], ["in 60 Tagen", "2027-02-22", "60"], ["nie", "", ""],
      ]) await erfasse(name, { ablaufAm, ablaufVorwarnTage });
      const liste = await listeGegenstaende(editor, { hinweis: "ablauf", sortierung: "ablauf" });
      expect(liste.eintraege.map((e) => [e.name, e.ablauf?.stand])).toEqual([["gestern", "abgelaufen"], ["heute", "bald"], ["in 30 Tagen", "bald"], ["in 60 Tagen", "bald"]]);
      const start = await ladeStart(editor);
      expect([start.heute, start.ablauf.gesamt]).toEqual(["2026-12-24", 4]);

      vi.setSystemTime(new Date("2026-12-23T22:59:00Z"));
      expect((await listeGegenstaende(editor, { hinweis: "ablauf", sortierung: "ablauf" })).eintraege.map((e) => [e.name, e.ablauf?.stand])).toEqual([["gestern", "bald"]]);
    });

    it("Ausgebuchtes und Aufgebrauchtes läuft nicht ab", async () => {
      const a = await erfasse("Milch", { ablaufAm: "2026-12-01" });
      const b = await erfasse("Sahne", { ablaufAm: "2026-12-01" });
      await bucheAus(editor, a.exemplarId, 1);
      await bucheMenge(editor, b.exemplarId, "-1");
      expect(await namen({ hinweis: "ablauf" })).toEqual([]);
    });
  });

  describe("Suche und Liste", () => {
    let keller: string;
    let regal: string;
    beforeEach(async () => {
      keller = `raum:${(await legeRaumAn(editor, { name: "Keller" })).id}`;
      regal = `lagerort:${(await legeLagerortAn(editor, { name: "Regal 2", liegtIn: keller })).id}`;
    });
    const treffer = async (text: string) => (await suche(editor, text)).eintraege.map((e) => e.name);

    it("alle Wörter, verteilt über Name, Beschreibung, Barcode, Gruppe und Ort", async () => {
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "Werkzeug" });
      await erfasse("Bohrer", { ort: regal, beschreibung: "für Beton", barcode: "4006381", gruppeId });
      await erfasse("Bohrer klein");
      expect(await treffer("bohrer keller")).toEqual(["Bohrer"]);
      expect(await treffer("beton regal 2 werkzeug 638")).toEqual(["Bohrer"]);
      expect(await treffer("bohrer garage")).toEqual([]);
      expect(await treffer("   ")).toEqual([]);
      expect((await suche(editor, "bohrer keller")).eintraege[0]).toMatchObject({ bestand: "1", orte: [{ menge: "1", ort: { pfad: ["Keller", "Regal 2"] } }] });
    });

    it("Umlaute in jeder Schreibweise; SQL und JavaScript formen gleich um", async () => {
      await erfasse("Kreissäge Größe Öl");
      for (const s of ["kreissäge", "KREISSAEGE", "kreissage", "SÄGE", "groesse", "grosse", "oel"]) expect(await treffer(s), s).toEqual(["Kreissäge Größe Öl"]);
      for (const text of ["ÄÖÜ äöüß", "Crème Brûlée", "Ñandú ÅNGSTRÖM", "Feuerzeug", "100 % _\\ '"]) {
        const [zeile] = await db.$queryRaw<{ a: string; b: string }[]>`SELECT ${sqlUmlautPaar(Prisma.sql`${text}::text`)} AS a, ${sqlOhneUmlaut(Prisma.sql`${text}::text`)} AS b`;
        expect(zeile).toEqual({ a: mitUmlautPaar(text), b: ohneUmlaut(text) });
      }
    });

    it("Sonderzeichen wörtlich", async () => {
      await erfasse("Rabatt 50%");
      await erfasse("a_b");
      await erfasse("axb");
      await erfasse("C:\\Pfad 'x'");
      expect(await treffer("%")).toEqual(["Rabatt 50%"]);
      expect(await treffer("a_b")).toEqual(["a_b"]);
      expect(await treffer("\\")).toEqual(["C:\\Pfad 'x'"]);
      expect(await treffer("'x'")).toEqual(["C:\\Pfad 'x'"]);
    });

    it("Namenstreffer zuerst: genau, am Anfang, im Namen, dann der Rest", async () => {
      await erfasse("Zubehör", { beschreibung: "Bohrer" });
      await erfasse("Akku-Bohrer");
      await erfasse("Bohrer Set");
      await erfasse("Bohrer");
      expect(await treffer("bohrer")).toEqual(["Bohrer", "Bohrer Set", "Akku-Bohrer", "Zubehör"]);
    });

    it("findet Orte über ihren eigenen Namen und Personen", async () => {
      expect((await suche(editor, "keller regal")).orte.map((o) => o.pfad.join(" › "))).toEqual(["Keller › Regal 2"]);
      expect((await suche(editor, "keller")).orte.map((o) => o.name)).toEqual(["Keller"]);
      await erfasse("Buch", { ort: `person:${await legeNutzerAn("VIEWER")}` });
      expect(await treffer("viewer buch")).toEqual(["Buch"]);
    });

    it("kürzt nie still: Gesamtzahl und Seiten", async () => {
      await db.gegenstand.createMany({ data: Array.from({ length: 73 }, (_, i) => ({ name: `Schraube ${String(i).padStart(2, "0")}`, einheitId: "einheit-stueck" })) });
      const s = await suche(editor, "schraube");
      expect([s.eintraege.length, s.gesamt]).toEqual([8, 73]);
      const zwei = await listeGegenstaende(editor, { suche: "schraube", seite: 2 });
      expect([zwei.eintraege.length, zwei.gesamt, zwei.eintraege[0].name]).toEqual([23, 73, "Schraube 50"]);
      expect((await listeGegenstaende(editor, { seite: 99 })).seite).toBe(1);
    });

    it("Filter nach Ort samt Unterorten, Person, ohne Ort und Gruppe", async () => {
      const person = `person:${await legeNutzerAn("VIEWER")}`;
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "G" });
      await erfasse("im Regal", { ort: regal, gruppeId });
      await erfasse("im Keller", { ort: keller });
      await erfasse("bei Person", { ort: person });
      await erfasse("nirgends");
      expect(await namen({ ort: keller })).toEqual(["im Keller", "im Regal"]);
      expect(await namen({ ort: regal })).toEqual(["im Regal"]);
      expect(await namen({ ort: person })).toEqual(["bei Person"]);
      expect(await namen({ ort: "ohne" })).toEqual(["nirgends"]);
      expect(await namen({ gruppeId })).toEqual(["im Regal"]);
      expect(await namen({ ort: "Unsinn" })).toEqual([]);
      expect(await namen({ sortierung: "neu" })).toEqual(["nirgends", "bei Person", "im Keller", "im Regal"]);
    });

    it("mehrere Exemplare am selben Ort stehen einmal mit ihrer Summe da", async () => {
      const { id } = await erfasse("Dübel", { ort: regal, menge: "2" });
      await legeExemplarAn(editor, id, { menge: "0,5", ort: regal });
      await legeExemplarAn(editor, id, { menge: "4", ort: keller });
      const [eintrag] = (await listeGegenstaende(editor)).eintraege;
      expect([eintrag.bestand, eintrag.orte.map((o) => [o.ort.schluessel, o.menge])]).toEqual(["6.5", [[regal, "2.5"], [keller, "4"]]]);
    });

    it("ablegen lassen sich nur vorhandene, nicht verliehene Exemplare", async () => {
      const { id, exemplarId } = await erfasse("Leiter", { ort: keller, menge: "2" });
      const verliehen = await legeExemplarAn(editor, id, { menge: "1", ort: "" });
      await db.verleih.create({ data: { exemplarId: verliehen.id, an: "Anna", verliehenAm: new Date("2026-12-01") } });
      await bucheAus(editor, (await legeExemplarAn(editor, id, { menge: "1", ort: "" })).id, 1);
      expect(await sucheAblegbare(editor, "leiter")).toMatchObject({ gesamt: 1, gezeigt: 1, eintraege: [{ id: exemplarId, menge: "2", teilbar: true, ort: { pfad: ["Keller"] } }] });
    });

    it("ähnliche beim Erfassen: in beide Richtungen, nicht schon ab dem ersten Buchstaben", async () => {
      await erfasse("Batterien AA");
      await erfasse("Hammer");
      const aehnlich = async (n: string) => (await findeAehnliche(editor, n)).map((g) => g.name);
      expect(await aehnlich("batt")).toEqual(["Batterien AA"]);
      expect(await aehnlich("Batterien AA Varta")).toEqual(["Batterien AA"]);
      expect(await aehnlich("ba")).toEqual([]);
      expect(await aehnlich("Schraubenzieher")).toEqual([]);
    });
  });

  it("Startseite: verliehen mit Rückgabe, zuletzt Erfasstes zuerst", async () => {
    const { exemplarId } = await erfasse("Leiter");
    await erfasse("Hammer");
    await db.verleih.create({ data: { exemplarId, an: "Anna", verliehenAm: new Date("2020-01-01"), rueckgabeGeplant: new Date("2020-02-01") } });
    const start = await ladeStart(editor);
    expect(start.verliehen).toMatchObject({ gesamt: 1, eintraege: [{ name: "Leiter", an: "Anna", seit: "2020-01-01", bis: "2020-02-01", ueberfaellig: true }] });
    expect(start.neu.eintraege.map((e) => e.name)).toEqual(["Hammer", "Leiter"]);
    expect(await namen({ hinweis: "verliehen" })).toEqual(["Leiter"]);
  });

  describe("Listen", () => {
    it("in Gebrauch nicht löschbar, die Meldung nennt die Anzahl", async () => {
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "Werkzeug" });
      const { id: artId } = await legeArtAn(editor, { name: "Koffer", symbol: "luggage", farbe: "rot" });
      await erfasse("Hammer", { gruppeId });
      await erfasse("Zange", { gruppeId });
      await legeLagerortAn(editor, { name: "K1", liegtIn: `raum:${(await legeRaumAn(editor, { name: "Keller" })).id}`, artId });
      await expect(loescheEinheit(admin, "einheit-stueck")).rejects.toThrow("Es hängen noch 2 Gegenstände daran.");
      await expect(loescheGruppe(admin, gruppeId)).rejects.toThrow("Es hängen noch 2 Gegenstände daran.");
      await expect(loescheArt(admin, artId)).rejects.toThrow("Es hängt noch 1 Lagerort daran.");
      await loescheEinheit(admin, "einheit-cm");
      await loescheArt(admin, "art-fach");
      await expect(loescheEinheit(admin, "einheit-cm")).rejects.toThrow(NichtGefundenFehler);
    });

    it("Namen sind eindeutig ohne Groß/Klein, der Schlüssel findet eine freie Nummer", async () => {
      const doppelt = { feldFehler: { name: "Diesen Namen gibt es schon." } };
      await expect(legeEinheitAn(editor, { name: "stück" })).rejects.toMatchObject(doppelt);
      await expect(aktualisiereEinheit(editor, "einheit-g", 1, { name: "KG" })).rejects.toMatchObject(doppelt);
      await legeGruppeAn(editor, { name: "Öle" });
      await expect(legeGruppeAn(editor, { name: "ÖLE" })).rejects.toMatchObject(doppelt);
      await expect(legeArtAn(editor, { name: "kiste" })).rejects.toMatchObject(doppelt);
      const { id } = await legeEinheitAn(editor, { name: "k g", mehrzahl: "" });
      expect(await db.einheit.findUnique({ where: { id } })).toMatchObject({ schluessel: "k-g", mehrzahl: null });
      const zweite = await legeEinheitAn(editor, { name: "k-g" });
      expect(await db.einheit.findUnique({ where: { id: zweite.id } })).toMatchObject({ schluessel: "k-g-2" });
      expect((await ladeFormularListen(editor)).einheiten[0].name).toBe("Stück");
    });
  });
});
