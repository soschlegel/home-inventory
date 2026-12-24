import { beforeEach, describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { akteur, hatTestDatenbank, legeNutzerAn, mitFrischerDatenbank } from "@/server/test-hilfe";
import { aktualisiereExemplar, bucheAus, bucheMenge, holeZurueck, lagereUm, legeExemplarAn, loescheExemplar, nimmUmlagernZurueck } from "./exemplare";
import { erfasseGegenstand, ladeGegenstand } from "./gegenstaende";
import { legeLagerortAn } from "./lagerorte";
import { legeRaumAn } from "./raeume";

const editor = akteur("EDITOR");
const admin = akteur("ADMIN");

describe.skipIf(!hatTestDatenbank)("Exemplare", () => {
  mitFrischerDatenbank();

  let raum: string;
  let kiste: string;
  let id: string;
  let gegenstandId: string;
  beforeEach(async () => {
    const raumId = (await legeRaumAn(editor, { name: "Keller" })).id;
    raum = `raum:${raumId}`;
    kiste = `lagerort:${(await legeLagerortAn(editor, { name: "Kiste", liegtIn: raum })).id}`;
    ({ id: gegenstandId, exemplarId: id } = await erfasseGegenstand(editor, {
      name: "Batterien", einheitId: "einheit-stueck", menge: "10", ort: raum, ablaufAm: "2027-05-01", kaufpreisCent: "4,99", zustand: "NEU",
    }));
  });
  const alle = async () =>
    (await ladeGegenstand(editor, gegenstandId)).exemplare.map((e) => [e.menge, e.ort.schluessel]).sort((a, b) => a[1].localeCompare(b[1]));
  const verleihe = () => db.verleih.create({ data: { exemplarId: id, an: "Anna", verliehenAm: new Date("2026-12-01") } });

  it("3 von 10 umlagern teilt und übernimmt die Angaben", async () => {
    const u = await lagereUm(editor, id, 1, { ort: kiste, menge: "3" });
    expect(await alle()).toEqual([["3", kiste], ["7", raum]]);
    expect(u).toMatchObject({ geteiltVon: id, vorher: raum });
    const [alt, neu] = await Promise.all([id, u.id].map((e) => db.exemplar.findUniqueOrThrow({ where: { id: e } })));
    expect(neu).toMatchObject({ ablaufAm: alt.ablaufAm, kaufpreisCent: 499, zustand: "NEU", seriennummer: null, version: 1 });
    expect(alt.version).toBe(2);
  });

  it("die ganze Menge verschiebt das Exemplar selbst, auch mit anderer Schreibweise", async () => {
    expect(await lagereUm(editor, id, 1, { ort: kiste, menge: "10,000" })).toEqual({ id, version: 2, geteiltVon: null, vorher: raum });
    expect(await alle()).toEqual([["10", kiste]]);
    await lagereUm(editor, id, 2, { ort: "" });
    expect(await alle()).toEqual([["10", ""]]);
    await expect(lagereUm(editor, id, 3, { ort: "" })).rejects.toThrow("schon keinen Ort");
  });

  it("teilt genau, auch mit Nachkommastellen", async () => {
    await lagereUm(editor, id, 1, { ort: kiste, menge: "0,1" });
    expect(await alle()).toEqual([["0.1", kiste], ["9.9", raum]]);
  });

  it("lehnt zu viel, null, denselben Ort und unbekannte Ziele ab", async () => {
    await expect(lagereUm(editor, id, 1, { ort: kiste, menge: "10,001" })).rejects.toThrow("Hier sind nur 10\u00a0Stück.");
    await expect(lagereUm(editor, id, 1, { ort: kiste, menge: "0" })).rejects.toThrow(EingabeFehler);
    await expect(lagereUm(editor, id, 1, { ort: raum, menge: "3" })).rejects.toThrow("schon an diesem Ort");
    for (const ort of ["lagerort:weg", "raum:weg", "person:weg"]) await expect(lagereUm(editor, id, 1, { ort })).rejects.toThrow(RegelFehler);
    for (const ort of [undefined, "keller"]) await expect(lagereUm(editor, id, 1, { ort })).rejects.toThrow(EingabeFehler);
    expect(await alle()).toEqual([["10", raum]]);
  });

  it("bei einer Person", async () => {
    const person = `person:${await legeNutzerAn("VIEWER")}`;
    await lagereUm(editor, id, 1, { ort: person, menge: "2" });
    expect(await alle()).toEqual([["2", person], ["8", raum]]);
  });

  it("mit Seriennummer nur als Ganzes", async () => {
    await aktualisiereExemplar(editor, id, 1, { seriennummer: "SN-1" });
    await expect(lagereUm(editor, id, 2, { ort: kiste, menge: "3" })).rejects.toThrow(/Seriennummer/);
    await lagereUm(editor, id, 2, { ort: kiste });
    expect(await db.exemplar.findUnique({ where: { id } })).toMatchObject({ seriennummer: "SN-1" });
  });

  it("gleichzeitige Teilungen und Entnahmen nehmen nie mehr, als da ist", async () => {
    for (let runde = 0; runde < 6; runde++) {
      const { id: g, exemplarId } = await erfasseGegenstand(editor, { name: `Nägel ${runde}`, einheitId: "einheit-stueck", menge: "10", ort: raum });
      const ergebnisse = await Promise.allSettled([
        lagereUm(editor, exemplarId, 1, { ort: kiste, menge: "6" }),
        lagereUm(editor, exemplarId, 1, { ort: "", menge: "6" }),
        bucheMenge(editor, exemplarId, "-6"),
      ]);
      expect(ergebnisse.filter((e) => e.status === "fulfilled")).toHaveLength(1);
      const mengen = (await db.exemplar.findMany({ where: { gegenstandId: g } })).map((e) => e.menge.toNumber()).sort();
      expect(ergebnisse[2].status === "fulfilled" ? [4] : [4, 6]).toEqual(mengen);
    }
  });

  it("buchen: gleichzeitige Entnahmen zählen alle, unter null geht es nicht", async () => {
    await Promise.all(Array.from({ length: 8 }, () => bucheMenge(editor, id, "-1")));
    expect(await bucheMenge(editor, id, "0.5")).toMatchObject({ menge: "2.5" });
    await expect(bucheMenge(editor, id, "-3")).rejects.toThrow("Es sind nur noch 2,5\u00a0Stück da.");
    await expect(bucheMenge(editor, id, "999999999")).rejects.toThrow("zu groß");
    for (const unsinn of ["", "1,5", "x", 1, undefined]) await expect(bucheMenge(editor, id, unsinn)).rejects.toThrow(EingabeFehler);
    expect(await bucheMenge(editor, id, "-2.5")).toMatchObject({ menge: "0" });
  });

  it("Rückgängig: ganz zurück an den alten Ort, geteilt wieder zusammen", async () => {
    await nimmUmlagernZurueck(editor, await lagereUm(editor, id, 1, { ort: kiste }));
    expect(await alle()).toEqual([["10", raum]]);
    const teil = await lagereUm(editor, id, 3, { ort: kiste, menge: "3" });
    await bucheMenge(editor, id, "-1");
    await nimmUmlagernZurueck(editor, teil);
    expect(await alle()).toEqual([["9", raum]]);
    await expect(nimmUmlagernZurueck(editor, teil)).rejects.toThrow(NichtGefundenFehler);
  });

  it("Rückgängig nicht mehr nach einer Änderung und nie für fremde Exemplare", async () => {
    const teil = await lagereUm(editor, id, 1, { ort: kiste, menge: "3" });
    const anderes = await legeExemplarAn(editor, gegenstandId, { menge: "1", ort: "" });
    await expect(nimmUmlagernZurueck(editor, { ...teil, id: anderes.id })).rejects.toThrow(NichtGefundenFehler);
    await bucheMenge(editor, teil.id, "-1");
    await expect(nimmUmlagernZurueck(editor, teil)).rejects.toThrow(KonfliktFehler);
    expect(await db.exemplar.count()).toBe(3);
  });

  it("ausbuchen und zurückholen behalten Ort und Menge", async () => {
    const { version } = await bucheAus(editor, id, 1);
    expect(await ladeGegenstand(editor, gegenstandId)).toMatchObject({ bestand: "0", exemplare: [], ausgebucht: [{ id }] });
    await expect(bucheAus(editor, id, version)).rejects.toThrow("schon ausgebucht");
    for (const versuch of [() => lagereUm(editor, id, version, { ort: kiste }), () => bucheMenge(editor, id, "-1")]) await expect(versuch()).rejects.toThrow("zuerst zurückholen");
    const zurueck = await holeZurueck(editor, id, version);
    expect(await alle()).toEqual([["10", raum]]);
    await expect(holeZurueck(editor, id, zurueck.version)).rejects.toThrow("nicht ausgebucht");
  });

  it("verliehen: weder umlagern noch ausbuchen, buchen oder löschen, bis es zurück ist", async () => {
    const { id: verleihId } = await verleihe();
    for (const versuch of [
      () => lagereUm(editor, id, 1, { ort: kiste }),
      () => lagereUm(editor, id, 1, { ort: kiste, menge: "3" }),
      () => bucheAus(editor, id, 1),
      () => bucheMenge(editor, id, "-1"),
      () => aktualisiereExemplar(editor, id, 1, { menge: "9" }),
      () => loescheExemplar(admin, id),
    ]) {
      await expect(versuch()).rejects.toThrow(/^Verliehen an Anna/);
    }
    await aktualisiereExemplar(editor, id, 1, { menge: "10", notiz: "mit Ladegerät" });
    await db.verleih.update({ where: { id: verleihId }, data: { zurueckAm: new Date("2026-12-20") } });
    await lagereUm(editor, id, 2, { ort: kiste });
  });

  it("prüft die Angaben und meldet am Feld", async () => {
    const fehler = await aktualisiereExemplar(editor, id, 1, {
      menge: "-1", kaufdatum: "2026-02-30", kaufpreisCent: "viel", kauflink: "javascript:alert(1)", zustand: "KAPUTT",
    }).catch((f: EingabeFehler) => f.feldFehler);
    expect(Object.keys(fehler as object).sort()).toEqual(["kaufdatum", "kauflink", "kaufpreisCent", "menge", "zustand"]);
    await aktualisiereExemplar(editor, id, 1, { kauflink: "laden.de/x?a=1", ablaufAm: "" });
    expect(await db.exemplar.findUnique({ where: { id } })).toMatchObject({ kauflink: "https://laden.de/x?a=1", ablaufAm: null, kaufpreisCent: 499 });
  });

  it("jede Änderung steht im AuditLog", async () => {
    await bucheMenge(editor, id, "-1");
    await lagereUm(editor, id, 2, { ort: kiste, menge: "2" });
    const { version } = await bucheAus(editor, id, 3);
    await holeZurueck(editor, id, version);
    await loescheExemplar(admin, id);
    const aktionen = await db.auditLog.findMany({ where: { objektId: id }, orderBy: { zeitpunkt: "asc" } });
    expect(aktionen.map((a) => a.aktion)).toEqual(["buchen", "teilen", "ausbuchen", "zurueckholen", "loeschen"]);
  });
});
