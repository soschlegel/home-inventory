// Regeln, die die Datenbank selbst durchsetzt: CHECK-Bedingungen, Teilindizes, Eindeutigkeit ohne Groß/Klein, Anfangsbestand.

import { beforeEach, describe, expect, it } from "vitest";
import { FARBEN } from "@/lib/farben";
import { SYMBOLE } from "@/lib/symbole";
import { db } from "@/server/db";
import { istDoppelt } from "@/server/dienste/gemeinsam";
import { akteur, hatTestDatenbank, mitFrischerDatenbank } from "@/server/test-hilfe";
import { auditEintrag, systemEintrag } from "./audit";

const TAG = new Date("2026-12-24");

describe.skipIf(!hatTestDatenbank)("Schema", () => {
  mitFrischerDatenbank();

  let raumId: string;
  let lagerortId: string;
  let gegenstandId: string;
  let nutzerId: string;

  beforeEach(async () => {
    raumId = (await db.raum.create({ data: { name: "Keller", standortId: "standort-zuhause" } })).id;
    lagerortId = (await db.lagerort.create({ data: { name: "Regal", raumId, kennung: "AB12CD" } })).id;
    gegenstandId = (await db.gegenstand.create({ data: { name: "Schrauben", einheitId: "einheit-stueck" } })).id;
    nutzerId = (await db.user.create({ data: { email: "a@example.com" } })).id;
  });

  it("Exemplar: höchstens ein Ort", async () => {
    for (const ort of [{}, { lagerortId }, { raumId }, { beiNutzerId: nutzerId }]) {
      await expect(db.exemplar.create({ data: { gegenstandId, ...ort } })).resolves.toBeTruthy();
    }
    for (const ort of [{ lagerortId, raumId }, { raumId, beiNutzerId: nutzerId }, { lagerortId, raumId, beiNutzerId: nutzerId }]) {
      await expect(db.exemplar.create({ data: { gegenstandId, ...ort } })).rejects.toThrow(/Exemplar_hoechstens_ein_ort/);
    }
  });

  it("Mengen, Preise und Mindestbestände sind nie negativ; null ist erlaubt", async () => {
    await expect(db.exemplar.create({ data: { gegenstandId, menge: 0 } })).resolves.toBeTruthy();
    await expect(db.exemplar.create({ data: { gegenstandId, menge: -0.001 } })).rejects.toThrow(/Exemplar_menge/);
    await expect(db.exemplar.create({ data: { gegenstandId, kaufpreisCent: -1 } })).rejects.toThrow(/Exemplar_kaufpreis/);
    await expect(db.gegenstand.update({ where: { id: gegenstandId }, data: { mindestbestand: -1 } })).rejects.toThrow(/Gegenstand_mindestbestand/);
    await expect(db.gegenstand.update({ where: { id: gegenstandId }, data: { ablaufVorwarnTage: -1 } })).rejects.toThrow(/Gegenstand_vorwarntage/);
    await expect(db.artikelgruppe.create({ data: { name: "Batterien", mindestbestand: -1 } })).rejects.toThrow(/Artikelgruppe_mindestbestand/);
  });

  it("Anhang: genau ein Ort", async () => {
    const exemplarId = (await db.exemplar.create({ data: { gegenstandId } })).id;
    const datei = { art: "FOTO", dateiname: "a.jpg", mimeTyp: "image/jpeg", groesse: 1, sha256: "0" } as const;
    for (const ort of [{ gegenstandId }, { exemplarId }, { lagerortId }]) {
      await expect(db.anhang.create({ data: { ...datei, ...ort } })).resolves.toBeTruthy();
    }
    for (const ort of [{}, { gegenstandId, exemplarId }, { gegenstandId, lagerortId }]) {
      await expect(db.anhang.create({ data: { ...datei, ...ort } })).rejects.toThrow(/Anhang_genau_ein_ort/);
    }
  });

  it("Anhang: je Ort derselbe Inhalt nur einmal, höchstens ein Hauptfoto, und das ist ein Foto", async () => {
    const exemplarId = (await db.exemplar.create({ data: { gegenstandId } })).id;
    const lege = (daten: object) => db.anhang.create({ data: { art: "FOTO", dateiname: "a.jpg", mimeTyp: "image/jpeg", groesse: 1, sha256: "0", ...daten } });
    for (const ort of [{ gegenstandId }, { exemplarId }, { lagerortId }]) {
      await lege({ ...ort, hauptfoto: true });
      await expect(lege(ort)).rejects.toSatisfy(istDoppelt);
      await expect(lege({ ...ort, sha256: "1", hauptfoto: true })).rejects.toSatisfy(istDoppelt);
      await expect(lege({ ...ort, sha256: "1" })).resolves.toBeTruthy();
    }
    await expect(db.anhang.updateMany({ where: { hauptfoto: true }, data: { art: "RECHNUNG" } })).rejects.toThrow(/Anhang_hauptfoto_ist_foto/);
  });

  it("Verleih: höchstens ein offener je Exemplar, Rückgabe nicht vor Beginn", async () => {
    const exemplarId = (await db.exemplar.create({ data: { gegenstandId } })).id;
    const erster = await db.verleih.create({ data: { exemplarId, an: "Anna", verliehenAm: TAG } });
    const zweiter = db.verleih.create({ data: { exemplarId, an: "Ben", verliehenAm: TAG } });
    await expect(zweiter).rejects.toSatisfy(istDoppelt);
    await expect(db.verleih.update({ where: { id: erster.id }, data: { zurueckAm: new Date("2026-12-23") } })).rejects.toThrow(/Verleih_zurueck/);
    await db.verleih.update({ where: { id: erster.id }, data: { zurueckAm: TAG } });
    await expect(db.verleih.create({ data: { exemplarId, an: "Ben", verliehenAm: TAG } })).resolves.toBeTruthy();
  });

  it("Artikelgruppe und Schlagwort: Name eindeutig ohne Groß/Klein, auch mit Umlauten", async () => {
    await db.artikelgruppe.create({ data: { name: "Öle" } });
    await expect(db.artikelgruppe.create({ data: { name: "öLE" } })).rejects.toSatisfy(istDoppelt);
    await expect(db.artikelgruppe.create({ data: { name: "Öle fein" } })).resolves.toBeTruthy();
    await db.schlagwort.create({ data: { name: "Werkzeug" } });
    await expect(db.schlagwort.create({ data: { name: "werkzeug" } })).rejects.toSatisfy(istDoppelt);
  });

  it("Einkaufsposten: genau eines von Gruppe, Gegenstand, Text; je Ware höchstens ein offener; Mengen über 0", async () => {
    const gruppeId = (await db.artikelgruppe.create({ data: { name: "Milch" } })).id;
    for (const daten of [{}, { gruppeId, gegenstandId }, { gegenstandId, text: "Brot" }]) {
      await expect(db.einkaufsposten.create({ data: daten })).rejects.toThrow(/Einkaufsposten_genau_eines/);
    }
    for (const daten of [{ gruppeId }, { gegenstandId }]) {
      const { id } = await db.einkaufsposten.create({ data: daten });
      await expect(db.einkaufsposten.create({ data: daten })).rejects.toSatisfy(istDoppelt);
      await db.einkaufsposten.update({ where: { id }, data: { erledigtAm: new Date() } });
      await expect(db.einkaufsposten.create({ data: daten })).resolves.toBeTruthy();
    }
    await db.einkaufsposten.createMany({ data: [{ text: "Brot" }, { text: "Brot" }] });
    for (const menge of [{ menge: 0 }, { hakenMenge: -1 }]) await expect(db.einkaufsposten.create({ data: { text: "Brot", ...menge } })).rejects.toThrow(/Einkaufsposten_mengen_positiv/);
  });

  it("Geschäft: Name eindeutig ohne Groß/Klein, benutzt nicht löschbar; Einkaufszeile: höchstens ein Ort, Menge über 0", async () => {
    const { id: geschaeftId } = await db.geschaeft.create({ data: { name: "Lidl" } });
    await expect(db.geschaeft.create({ data: { name: "LIDL" } })).rejects.toSatisfy(istDoppelt);
    const { id: einkaufId } = await db.einkauf.create({ data: { geschaeftId, datum: TAG } });
    await expect(db.geschaeft.delete({ where: { id: geschaeftId } })).rejects.toThrow();
    const zeile = { einkaufId, reihenfolge: 0, text: "Milch" };
    await expect(db.einkaufszeile.create({ data: { ...zeile, raumId, lagerortId } })).rejects.toThrow(/Einkaufszeile_hoechstens_ein_ort/);
    await expect(db.einkaufszeile.create({ data: { ...zeile, menge: 0 } })).rejects.toThrow(/Einkaufszeile_menge_positiv/);
  });

  it("Lagerort: nicht in sich selbst, Kennung aus 6 Zeichen und eindeutig", async () => {
    await expect(db.lagerort.update({ where: { id: lagerortId }, data: { elternId: lagerortId } })).rejects.toThrow(/Lagerort_nicht_in_sich/);
    for (const kennung of ["AB12C", "ab12cd", "AB12CDE", "AB-2CD"]) {
      await expect(db.lagerort.create({ data: { name: "Fach", raumId, kennung } })).rejects.toThrow(/Lagerort_kennung_form/);
    }
    await expect(db.lagerort.create({ data: { name: "Fach", raumId, kennung: "AB12CD" } })).rejects.toSatisfy(istDoppelt);
  });

  it("Unterorte liegen im Raum ihres Elternorts und wandern mit in einen anderen Raum", async () => {
    const garage = (await db.raum.create({ data: { name: "Garage", standortId: "standort-zuhause" } })).id;
    await expect(db.lagerort.create({ data: { name: "Fach", raumId: garage, elternId: lagerortId, kennung: "FACH01" } })).rejects.toThrow();
    const fach = await db.lagerort.create({ data: { name: "Fach", raumId, elternId: lagerortId, kennung: "FACH01" } });
    const kiste = await db.lagerort.create({ data: { name: "Kiste", raumId, elternId: fach.id, kennung: "KISTE1" } });
    await db.lagerort.update({ where: { id: lagerortId }, data: { raumId: garage } });
    const orte = await db.lagerort.findMany({ where: { id: { in: [lagerortId, fach.id, kiste.id] } } });
    expect(orte.map((o) => o.raumId)).toEqual([garage, garage, garage]);
  });

  it("belegte Einheiten, Räume und Orte mit Unterorten lassen sich nicht löschen", async () => {
    await db.lagerort.create({ data: { name: "Fach", raumId, elternId: lagerortId, kennung: "FACH01" } });
    await expect(db.einheit.delete({ where: { id: "einheit-stueck" } })).rejects.toThrow();
    await expect(db.raum.delete({ where: { id: raumId } })).rejects.toThrow();
    await expect(db.lagerort.delete({ where: { id: lagerortId } })).rejects.toThrow();
  });

  it("Anfangsbestand: Standort, Einheiten und Lagerort-Arten mit bekannten Symbolen und Farben", async () => {
    expect((await db.standort.findMany()).map((s) => s.name)).toEqual(["Zuhause"]);
    expect((await db.einheit.findMany()).map((e) => e.name).sort()).toEqual(
      ["Stück", "Packung", "Paar", "Set", "Dose", "Flasche", "Rolle", "g", "kg", "ml", "l", "m", "cm"].sort(),
    );
    const arten = await db.lagerortArt.findMany();
    expect(arten.map((a) => a.name).sort()).toEqual(["Fach", "Kiste", "Regal", "Schrank", "Schublade", "Sonstiges"]);
    for (const art of arten) {
      expect(SYMBOLE.map((s) => s.name), art.name).toContain(art.symbol);
      expect(FARBEN.map((f) => f.name), art.name).toContain(art.farbe);
    }
  });

  it("Freigabe: Adresse eindeutig und klein geschrieben", async () => {
    const lege = (email: string) => db.freigabe.create({ data: { email, rolle: "VIEWER", freigegebenVonId: "x" } });
    await lege("a@example.net");
    await expect(lege("a@example.net")).rejects.toThrow();
    await expect(lege("B@example.net")).rejects.toThrow();
  });

  it("AuditLog: Person im Web, Hintergrund-Jobs ohne Person", async () => {
    await db.$transaction(async (tx) => {
      await auditEintrag(tx, akteur("EDITOR"), "anlegen", "Raum", raumId, { name: "Keller" });
      await systemEintrag(tx, "nachführen", "Raum", raumId);
    });
    const eintraege = await db.auditLog.findMany({ where: { objektId: raumId }, orderBy: { kanal: "asc" } });
    expect(eintraege.map((e) => [e.kanal, e.nutzerId, e.details])).toEqual([
      ["WEB", "nutzer-editor", { name: "Keller" }],
      ["SYSTEM", null, null],
    ]);
  });
});
