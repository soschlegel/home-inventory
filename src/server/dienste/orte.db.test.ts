// Standorte, Räume und Lagerorte: Baum, Umhängen, Kreise, Löschen nur leer.

import { beforeEach, describe, expect, it } from "vitest";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { akteur, hatTestDatenbank, legeNutzerAn, mitFrischerDatenbank } from "@/server/test-hilfe";
import { bucheAus, holeZurueck, legeExemplarAn, lagereUm } from "./exemplare";
import { erfasseGegenstand } from "./gegenstaende";
import { aktualisiereLagerort, haengeLagerortUm, ladeInhalt, ladeLagerort, ladeOrte, legeLagerortAn, loescheLagerort } from "./lagerorte";
import { aktualisiereRaum, ladeRaum, legeRaumAn, loescheRaum } from "./raeume";
import { legeStandortAn, listeStandorte, loescheStandort } from "./standorte";

const editor = akteur("EDITOR");
const admin = akteur("ADMIN");

describe.skipIf(!hatTestDatenbank)("Orte", () => {
  mitFrischerDatenbank();

  let keller: string;
  let garage: string;
  beforeEach(async () => {
    keller = (await legeRaumAn(editor, { name: "Keller", symbol: "warehouse" })).id;
    garage = (await legeRaumAn(editor, { name: "Garage" })).id;
  });

  const ort = async (name: string, liegtIn: string, artId = "") => (await legeLagerortAn(editor, { name, liegtIn, artId })).id;
  const ding = async (name: string, wo: string, menge = "1") => erfasseGegenstand(editor, { name, einheitId: "einheit-stueck", menge, ort: wo });
  const umhaengen = async (id: string, ziel: string) => haengeLagerortUm(editor, id, (await ladeLagerort(editor, id)).version, ziel);

  it("Baum in Reihenfolge, mit Pfad, Zahlen nach Wert sortiert und Anzahl samt Unterorten", async () => {
    const regal = await ort("Regal 10", `raum:${keller}`, "art-regal");
    await ort("Regal 2", `raum:${keller}`);
    const kiste = await ort("Kiste", `lagerort:${regal}`);
    const { id } = await ding("Kugeln", `lagerort:${kiste}`);
    await legeExemplarAn(editor, id, { menge: "2", ort: `lagerort:${regal}` });
    await ding("Hammer", `raum:${keller}`);

    const { orte, standorte } = await ladeOrte(editor);
    expect(orte.map((o) => [o.pfad.join(" › "), o.tiefe, o.direkt, o.gesamt])).toEqual([
      ["Keller", 0, 1, 2],
      ["Keller › Regal 2", 1, 0, 0],
      ["Keller › Regal 10", 1, 1, 1],
      ["Keller › Regal 10 › Kiste", 2, 1, 1],
      ["Garage", 0, 0, 0],
    ]);
    expect(orte[2]).toMatchObject({ symbol: "shelving-unit", farbe: "blau", artName: "Regal", eltern: `raum:${keller}` });
    expect(standorte).toHaveLength(1);
  });

  it("erst ab zwei Standorten beginnt der Pfad mit dem Standort", async () => {
    const { id } = await legeStandortAn(editor, { name: "Ferienhaus" });
    await legeRaumAn(editor, { name: "Bad", standortId: id });
    expect((await ladeOrte(editor)).orte.map((o) => o.pfad)).toEqual([["Zuhause", "Keller"], ["Zuhause", "Garage"], ["Ferienhaus", "Bad"]]);
  });

  it("Inhalt direkt oder samt Unterorten; Ausgebuchtes zählt nicht", async () => {
    const regal = await ort("Regal", `raum:${keller}`);
    await ding("Zange", `raum:${keller}`);
    const { exemplarId } = await ding("Ärmel", `lagerort:${regal}`);
    await ding("Bohrer", `lagerort:${regal}`);
    const raum = { art: "raum", id: keller } as const;
    expect((await ladeInhalt(editor, raum)).eintraege.map((e) => e.name)).toEqual(["Zange"]);
    const alles = await ladeInhalt(editor, raum, { samtUnterorten: true });
    expect([alles.gesamt, alles.eintraege.map((e) => e.name)]).toEqual([3, ["Ärmel", "Bohrer", "Zange"]]);
    expect(alles.eintraege[0].ort.pfad).toEqual(["Keller", "Regal"]);
    await bucheAus(editor, exemplarId, 1);
    expect((await ladeInhalt(editor, raum, { samtUnterorten: true })).gesamt).toBe(2);
  });

  it("Inhalt seitenweise mit Gesamtzahl; hinter dem Ende kommt die erste Seite", async () => {
    const { id } = await ding("Schraube", `raum:${keller}`);
    await db.exemplar.createMany({ data: Array.from({ length: 60 }, () => ({ gegenstandId: id, raumId: keller })) });
    const raum = { art: "raum", id: keller } as const;
    const seiten = [await ladeInhalt(editor, raum), await ladeInhalt(editor, raum, { seite: 2 }), await ladeInhalt(editor, raum, { seite: 9 })];
    expect(seiten.map((s) => [s.eintraege.length, s.gesamt, s.seite])).toEqual([[50, 61, 1], [11, 61, 2], [50, 61, 1]]);
    expect(new Set([...seiten[0].eintraege, ...seiten[1].eintraege].map((e) => e.exemplarId)).size).toBe(61);
  });

  it("Kennung: sechs Zeichen ohne verwechselbare, bei Kollision ein neuer Versuch", async () => {
    const id = await ort("Regal", `raum:${keller}`);
    const { kennung } = await db.lagerort.findUniqueOrThrow({ where: { id } });
    expect(kennung).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    const folge = [kennung, kennung, "NEU234"];
    const zweiter = await legeLagerortAn(editor, { name: "Fach", liegtIn: `raum:${keller}` }, () => folge.shift()!);
    expect((await db.lagerort.findUniqueOrThrow({ where: { id: zweiter.id } })).kennung).toBe("NEU234");
    await expect(legeLagerortAn(editor, { name: "Fach", liegtIn: `raum:${keller}` }, () => kennung)).rejects.toThrow();
  });

  it("ein Lagerort liegt immer in einem Raum oder Lagerort, den es gibt", async () => {
    for (const liegtIn of ["", "person:x"]) await expect(legeLagerortAn(editor, { name: "Fach", liegtIn })).rejects.toThrow(EingabeFehler);
    await expect(legeLagerortAn(editor, { name: "Fach", liegtIn: "lagerort:weg" })).rejects.toThrow(RegelFehler);
    await expect(legeLagerortAn(editor, { name: "Fach", liegtIn: `raum:${keller}`, artId: "weg" })).rejects.toThrow(RegelFehler);
  });

  it("Umhängen in einen anderen Raum nimmt den Unterbaum samt Inhalt mit", async () => {
    const regal = await ort("Regal", `raum:${keller}`);
    const fach = await ort("Fach", `lagerort:${regal}`);
    const kiste = await ort("Kiste", `lagerort:${fach}`);
    await ding("Kugeln", `lagerort:${kiste}`);
    const schrank = await ort("Schrank", `raum:${garage}`);

    await umhaengen(regal, `lagerort:${schrank}`);
    expect((await ladeOrte(editor)).orte.map((o) => o.pfad.join(" › "))).toEqual([
      "Keller", "Garage", "Garage › Schrank", "Garage › Schrank › Regal", "Garage › Schrank › Regal › Fach", "Garage › Schrank › Regal › Fach › Kiste",
    ]);
    expect((await ladeInhalt(editor, { art: "raum", id: garage }, { samtUnterorten: true })).gesamt).toBe(1);

    await umhaengen(fach, `raum:${keller}`);
    expect((await db.lagerort.findUniqueOrThrow({ where: { id: kiste } })).raumId).toBe(keller);
  });

  it("lehnt Kreise und das Umhängen an denselben Platz ab", async () => {
    const a = await ort("A", `raum:${keller}`);
    const b = await ort("B", `lagerort:${a}`);
    const c = await ort("C", `lagerort:${b}`);
    for (const ziel of [a, b, c]) await expect(umhaengen(a, `lagerort:${ziel}`)).rejects.toThrow(/nicht in sich selbst/);
    await expect(umhaengen(b, `lagerort:${a}`)).rejects.toThrow(/liegt schon dort/);
    await expect(umhaengen(a, `raum:${keller}`)).rejects.toThrow(/liegt schon dort/);
  });

  it("zwei gleichzeitige Umhängungen ergeben nie einen Kreis", async () => {
    for (let runde = 0; runde < 8; runde++) {
      const a = await ort(`A${runde}`, `raum:${keller}`);
      const b = await ort(`B${runde}`, `raum:${keller}`);
      const ergebnisse = await Promise.allSettled([haengeLagerortUm(editor, a, 1, `lagerort:${b}`), haengeLagerortUm(editor, b, 1, `lagerort:${a}`)]);
      expect(ergebnisse.map((e) => e.status).sort()).toEqual(["fulfilled", "rejected"]);
      expect(ergebnisse.find((e) => e.status === "rejected")?.reason).toBeInstanceOf(RegelFehler);
    }
    expect((await ladeOrte(editor)).orte).toHaveLength(2 + 16);
  });

  it("Raum und Lagerort lassen sich nur leer löschen; die Meldung nennt den Inhalt", async () => {
    const regal = await ort("Regal", `raum:${keller}`);
    const fach = await ort("Fach", `lagerort:${regal}`);
    const { exemplarId } = await ding("Hammer", `lagerort:${regal}`);
    await expect(loescheRaum(admin, keller)).rejects.toThrow("Der Raum „Keller“ kann nicht gelöscht werden: Darin sind noch 2 Lagerorte.");
    await expect(loescheLagerort(admin, regal)).rejects.toThrow("Darin sind noch 1 Unterort und 1 Exemplar.");
    await loescheLagerort(admin, fach);
    await expect(loescheLagerort(admin, regal)).rejects.toThrow(RegelFehler);

    // Ausgebuchtes hält den Ort nicht fest; zurückgeholt hat es dann keinen mehr.
    const { version } = await bucheAus(editor, exemplarId, 1);
    await loescheLagerort(admin, regal);
    await holeZurueck(editor, exemplarId, version);
    expect(await db.exemplar.findUnique({ where: { id: exemplarId } })).toMatchObject({ lagerortId: null, ausgebuchtAm: null });

    await loescheRaum(admin, keller);
    await expect(ladeRaum(editor, keller)).rejects.toThrow(NichtGefundenFehler);
    await expect(loescheRaum(admin, keller)).rejects.toThrow(NichtGefundenFehler);
  });

  it("Löschen und gleichzeitiges Ablegen: entweder bleibt der Ort oder das Ablegen scheitert", async () => {
    const { id, exemplarId } = await ding("Hammer", "");
    const ausgebucht = await legeExemplarAn(editor, id, { menge: "1", ort: "" });
    for (let runde = 0; runde < 12; runde++) {
      const lagerort = await ort(`Kiste ${runde}`, `raum:${keller}`);
      const ziel = `lagerort:${lagerort}`;
      const e = await db.exemplar.update({ where: { id: exemplarId }, data: { lagerortId: null } });
      const z = await db.exemplar.update({ where: { id: ausgebucht.id }, data: { lagerortId: lagerort, ausgebuchtAm: new Date() } });
      // Umlagern, Anlegen oder Zurückholen gegen Löschen, in wechselnder Reihenfolge
      const ablegen = [
        () => lagereUm(editor, exemplarId, e.version, { ort: ziel }),
        () => legeExemplarAn(editor, id, { menge: "1", ort: ziel }),
        () => holeZurueck(editor, ausgebucht.id, z.version),
      ][runde % 3];
      const loeschen = () => loescheLagerort(admin, lagerort);
      const [a, l] = runde % 2 ? await Promise.allSettled([ablegen(), loeschen()]) : (await Promise.allSettled([loeschen(), ablegen()])).reverse();
      const darin = await db.exemplar.count({ where: { lagerortId: lagerort, ausgebuchtAm: null } });
      if (l.status === "fulfilled") {
        // Zurückholen nach dem Löschen gelingt ohne Ort; Ablegen an einem gelöschten Ort scheitert.
        if (runde % 3 !== 2) expect(a.status).toBe("rejected");
        expect(darin).toBe(0);
      } else {
        expect(l.reason).toBeInstanceOf(RegelFehler);
        expect([a.status, darin]).toEqual(["fulfilled", 1]);
      }
    }
  });

  it("Ändern lässt fehlende Felder stehen und leert leere", async () => {
    const id = await ort("Regal", `raum:${keller}`, "art-regal");
    await aktualisiereLagerort(editor, id, 1, { name: "  Regal   links ", notiz: "a\r\nb" });
    expect(await ladeLagerort(editor, id)).toMatchObject({ name: "Regal links", artId: "art-regal", notiz: "a\nb", version: 2 });
    await aktualisiereLagerort(editor, id, 2, { name: "Regal", artId: "", notiz: " " });
    expect(await ladeLagerort(editor, id)).toMatchObject({ artId: null, notiz: null });
    await expect(aktualisiereRaum(editor, keller, 1, { name: "Keller", symbol: "keller" })).rejects.toMatchObject({ feldFehler: { symbol: expect.any(String) } });
  });

  it("Standorte: nur ohne Räume löschbar, der letzte bleibt", async () => {
    await expect(loescheStandort(admin, "standort-zuhause")).rejects.toThrow("Darin sind noch 2 Räume.");
    await loescheRaum(admin, keller);
    await loescheRaum(admin, garage);
    await expect(loescheStandort(admin, "standort-zuhause")).rejects.toThrow("Der letzte Standort");
    await legeStandortAn(editor, { name: "Ferienhaus" });
    await loescheStandort(admin, "standort-zuhause");
    expect((await listeStandorte(editor)).map((s) => s.name)).toEqual(["Ferienhaus"]);
  });

  it("Personen stehen für „bei Person“ bereit", async () => {
    const id = await legeNutzerAn("VIEWER");
    expect((await ladeOrte(editor)).personen).toEqual([{ id, name: "viewer" }]);
  });
});
