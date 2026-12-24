import { beforeEach, describe, expect, it } from "vitest";
import { sichtFuer, type Haken } from "@/lib/einkauf";
import { heuteInBerlin } from "@/lib/datum";
import { EingabeFehler, KonfliktFehler, RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { akteur, hatTestDatenbank, mitFrischerDatenbank } from "@/server/test-hilfe";
import { bucheEinkauf, ladeEinkauf, legeEinkaufAn, listeEinkaeufe, nimmEinkaufZurueck, pruefeEinkauf, speichereEinkauf, starteEinkauf, verwirfEinkauf } from "./einkaeufe";
import { ladeEinkaufsliste, nimmVonListe, setzeAufListe, sucheFuerListe, wendeAenderungenAn } from "./einkaufsliste";
import { bucheAus, bucheMenge, legeExemplarAn } from "./exemplare";
import { aktualisiereGegenstand, erfasseGegenstand, ladeGegenstand } from "./gegenstaende";
import { aktualisiereGeschaeft, legeGeschaeftAn, listeGeschaefte, loescheGeschaeft, setzeGeschaefte } from "./geschaefte";
import { aktualisiereGruppe, legeEinheitAn, legeGruppeAn, legeGruppenZusammen, listeGruppen } from "./listen";
import { legeRaumAn } from "./raeume";

const editor = akteur("EDITOR");
const admin = akteur("ADMIN");

let lidl: string, rewe: string, keller: string;
const gegenstand = async (name: string, menge = "0", mehr: Record<string, unknown> = {}) =>
  erfasseGegenstand(editor, { name, einheitId: "einheit-stueck", menge, ort: `raum:${keller}`, ...mehr });
const liste = async () => (await ladeEinkaufsliste(editor)).eintraege;
const kurz = async () => (await liste()).map((e) => [e.name, e.soll]);
const finde = async (name: string) => (await liste()).find((e) => e.name === name);
const bestand = async (id: string) => (await ladeGegenstand(editor, id)).bestand;

let uhr = 0;
const haken = (schluessel: string, h: Partial<Haken> | null = {}, mehr: { geraet?: string; stempel?: number; um?: number } = {}) => ({
  art: "haken",
  schluessel,
  haken: h && { sorteId: null, menge: "1", geschaeftId: null, ...h },
  kennung: `${mehr.geraet ?? "geraet-a"}.${mehr.um ?? ++uhr}`,
  stempel: mehr.stempel ?? Date.now(),
});
const sende = (...aenderungen: unknown[]) => wendeAenderungenAn(editor, aenderungen);
const zeile = (gegenstandId: string, menge: string, mehr: Record<string, unknown> = {}) => ({ gegenstandId, menge, ...mehr });
/** Geladene Zeilen, wie die Seite sie zurückschickt */
const zurueck = (e: Awaited<ReturnType<typeof ladeEinkauf>>) => e.zeilen.map((z) => ({ ...z, gegenstandId: z.gegenstand?.id ?? null }));
const kaufe = async (...zeilen: unknown[]) => {
  const { id } = await legeEinkaufAn(editor, { geschaeftId: lidl, zeilen });
  await bucheEinkauf(editor, id, 1, { geschaeftId: lidl, zeilen });
  return id;
};

describe.skipIf(!hatTestDatenbank)("Einkaufen", () => {
  mitFrischerDatenbank();
  beforeEach(async () => {
    lidl = (await legeGeschaeftAn(editor, { name: "Lidl" })).id;
    rewe = (await legeGeschaeftAn(editor, { name: "REWE" })).id;
    keller = (await legeRaumAn(editor, { name: "Keller" })).id;
  });

  describe("Geschäfte", () => {
    it("Name ohne Groß/Klein nur einmal, Reihenfolge, Löschen nur unbenutzt", async () => {
      await expect(legeGeschaeftAn(editor, { name: " lidl " })).rejects.toMatchObject({ feldFehler: { name: "Dieses Geschäft gibt es schon." } });
      await aktualisiereGeschaeft(editor, rewe, 1, { name: "Rewe", reihenfolge: "0" });
      expect((await listeGeschaefte(editor)).map((g) => g.name)).toEqual(["Rewe", "Lidl"]);
      const { id } = await gegenstand("Milch A", "0", { geschaeftIds: `${lidl},${rewe}` });
      await expect(loescheGeschaeft(admin, lidl)).rejects.toThrow("1 Gegenstand");
      await setzeGeschaefte(editor, id, [rewe]);
      expect((await ladeGegenstand(editor, id)).geschaefte.map((g) => g.name)).toEqual(["Rewe"]);
      await loescheGeschaeft(admin, lidl);
      await expect(setzeGeschaefte(editor, id, [lidl])).rejects.toThrow(RegelFehler);
    });

    it("Formular ohne das Feld lässt „Gibt es bei“ stehen, leer nimmt es weg", async () => {
      const { id } = await gegenstand("Milch A", "0", { geschaeftIds: lidl });
      const daten = { name: "Milch A", einheitId: "einheit-stueck" };
      await aktualisiereGegenstand(editor, id, 1, daten);
      expect((await ladeGegenstand(editor, id)).geschaefte).toHaveLength(1);
      await aktualisiereGegenstand(editor, id, 2, { ...daten, geschaeftIds: "" });
      expect((await ladeGegenstand(editor, id)).geschaefte).toEqual([]);
    });
  });

  describe("Liste", () => {
    it("Sicht je Geschäft: nur hier, auch woanders, ohne Geschäft, nur woanders", async () => {
      const milch = await legeGruppeAn(editor, { name: "Milch", mindestbestand: "3" });
      const a = await gegenstand("Milch A", "1", { gruppeId: milch.id, geschaeftIds: lidl });
      const b = await gegenstand("Milch B", "0", { gruppeId: milch.id, geschaeftIds: rewe });
      await gegenstand("Kekse", "0", { mindestbestand: "1", geschaeftIds: lidl });
      await gegenstand("Käse", "0", { mindestbestand: "1", geschaeftIds: rewe });
      await gegenstand("Salz", "0", { mindestbestand: "1" });
      await gegenstand("Genug", "5", { mindestbestand: "5" });
      const bei = async (g: string) => {
        const { abschnitte, woanders } = sichtFuer(await liste(), g);
        return [abschnitte.hier, abschnitte.auch, abschnitte.ohne].map((x) => x.map((e) => [e.eintrag.name, ...e.sorten.map((s) => s.name)])).concat([[[String(woanders)]]]);
      };
      expect(await bei(lidl)).toEqual([[["Kekse", "Kekse"]], [["Milch", "Milch A"]], [["Salz", "Salz"]], [["1"]]]);
      expect(await bei(rewe)).toEqual([[["Käse", "Käse"]], [["Milch", "Milch B"]], [["Salz", "Salz"]], [["1"]]]);
      expect((await finde("Milch"))?.soll).toBe("2");
      // Zuletzt gekaufte Sorte zuerst
      expect((await finde("Milch"))?.sorten.map((s) => s.id)).toEqual([a.id, b.id]);
      await kaufe(zeile(b.id, "0.5"));
      expect((await finde("Milch"))?.sorten.map((s) => s.id)).toEqual([b.id, a.id]);
    });

    it("eigener Mindestbestand und Gruppe zählen nicht doppelt", async () => {
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "Nudeln", mindestbestand: "5" });
      const penne = await gegenstand("Penne", "0", { gruppeId, mindestbestand: "2" });
      await gegenstand("Spaghetti", "1", { gruppeId });
      // Der Gruppe fehlen 4, davon stehen 2 als Penne da.
      expect(await kurz()).toEqual([["Nudeln", "2"], ["Penne", "2"]]);
      await sende(haken(`gegenstand:${penne.id}`, { menge: "4" }));
      expect(await kurz()).toEqual([["Penne", "2"]]);
      await sende(haken(`gegenstand:${penne.id}`, null));
      await setzeAufListe(editor, `gegenstand:${penne.id}`, { menge: "3" });
      expect(await kurz()).toEqual([["Nudeln", "1"], ["Penne", "3"]]);
    });

    it("von Hand auch ohne Mindestbestand, höchstens ein offener Posten, wieder wegnehmen", async () => {
      const { id } = await gegenstand("Kerzen", "5");
      const s = `gegenstand:${id}`;
      await Promise.all([1, 2, 3].map(() => setzeAufListe(editor, s, { menge: "2", geschaeftId: rewe })));
      expect(await db.einkaufsposten.count()).toBe(1);
      expect(await finde("Kerzen")).toMatchObject({ soll: "2", vonHand: true, geschaeftId: rewe, bedarf: null });
      expect((await ladeGegenstand(editor, id)).aufListe).toBe(true);
      await expect(setzeAufListe(editor, s, { menge: "0" })).rejects.toThrow(EingabeFehler);
      await nimmVonListe(editor, s);
      expect(await liste()).toEqual([]);
      const salz = await gegenstand("Salz", "0", { mindestbestand: "1" });
      await expect(nimmVonListe(editor, `gegenstand:${salz.id}`)).rejects.toThrow();
    });

    it("gedeckter Bedarf: Posten verschwindet, der alte Haken taucht beim nächsten Bedarf nicht wieder auf", async () => {
      const { id, exemplarId } = await gegenstand("Salz", "0", { mindestbestand: "1" });
      await sende(haken(`gegenstand:${id}`));
      expect((await finde("Salz"))?.haken).toMatchObject({ sorteId: id, menge: "1" });
      await bucheMenge(editor, exemplarId, "1");
      expect(await liste()).toEqual([]);
      await bucheMenge(editor, exemplarId, "-1");
      expect((await finde("Salz"))?.haken).toBeNull();
      // Auch über den Mindestbestand
      await sende(haken(`gegenstand:${id}`));
      const daten = { name: "Salz", einheitId: "einheit-stueck", mindestbestand: "" };
      await aktualisiereGegenstand(editor, id, 1, daten);
      await aktualisiereGegenstand(editor, id, 2, { ...daten, mindestbestand: "1" });
      expect((await finde("Salz"))?.haken).toBeNull();
    });

    it("Suche zum Ergänzen findet Gruppen und Gegenstände, mit Umlauten großzügig", async () => {
      await legeGruppeAn(editor, { name: "Käse" });
      await gegenstand("Bergkäse", "2");
      const treffer = await sucheFuerListe(editor, "kaese");
      expect([treffer.gruppen.map((g) => g.name), treffer.gegenstaende.map((g) => [g.name, g.bestand])]).toEqual([["Käse"], [["Bergkäse", "2"]]]);
    });
  });

  describe("Abhaken und Nachsenden", () => {
    let salz: string;
    beforeEach(async () => void (salz = `gegenstand:${(await gegenstand("Salz", "0", { mindestbestand: "4" })).id}`));

    it("doppelt und gleichzeitig: eine Zeile, ein Eintrag im Protokoll je Änderung", async () => {
      const a = haken(salz, { menge: "2" });
      const antworten = await Promise.all([1, 2, 3, 4].map(() => sende(a)));
      expect(antworten.flatMap((x) => x.verworfen)).toEqual([]);
      expect(await db.einkaufsposten.count()).toBe(1);
      expect(await db.auditLog.count({ where: { aktion: "abhaken" } })).toBe(1);
      await Promise.all(["b", "c", "d"].map((g, i) => sende(haken(salz, { menge: String(i + 1) }, { geraet: `geraet-${g}` }))));
      expect(await db.einkaufsposten.count()).toBe(1);
      expect((await finde("Salz"))?.haken).not.toBeNull();
    });

    it("veraltete Nachsendung überschreibt nichts Neueres und wird gemeldet", async () => {
      const damals = Date.now() - 60_000;
      await sende(haken(salz, { menge: "3" }, { geraet: "geraet-b" }));
      await sende(haken(salz, null, { geraet: "geraet-b" }));
      const antwort = await sende(haken(salz, { menge: "1" }, { stempel: damals }));
      expect(antwort.verworfen).toMatchObject([{ name: "„Salz“", grund: "inzwischen von jemand anderem geändert" }]);
      expect(antwort.liste.eintraege[0].haken).toBeNull();
      // Führt die alte Änderung zum selben Ergebnis, gibt es nichts zu melden.
      expect((await sende(haken(salz, null, { stempel: damals }))).verworfen).toEqual([]);
    });

    it("innerhalb eines Geräts gilt die letzte Änderung, auch wenn sie zuerst ankommt", async () => {
      const [erst, dann] = [haken(salz, { menge: "1" }), haken(salz, { menge: "2" })];
      await sende(dann);
      await sende(erst);
      expect((await finde("Salz"))?.haken?.menge).toBe("2");
    });

    it("öffnet Eingebuchtes nicht wieder, ein neuer Haken danach geht", async () => {
      const spaet = haken(salz, { menge: "4" }, { geraet: "geraet-b" });
      await sende(haken(salz, { menge: "1" }));
      const { id } = await starteEinkauf(editor, null);
      const e = await ladeEinkauf(editor, id);
      await bucheEinkauf(editor, id, e.version, { zeilen: zurueck(e) });
      const antwort = await sende(spaet);
      expect(antwort.verworfen).toMatchObject([{ grund: "schon eingebucht" }]);
      expect(antwort.liste.eintraege).toMatchObject([{ name: "Salz", soll: "3", haken: null }]);
      await sende(haken(salz, { menge: "3" }));
      expect((await finde("Salz"))?.haken?.menge).toBe("3");
    });

    it("eine Uhr in der Zukunft sperrt andere nicht aus", async () => {
      await sende(haken(salz, {}, { stempel: Date.now() + 86_400_000 }));
      expect((await sende(haken(salz, null, { geraet: "geraet-b", stempel: Date.now() + 5 }))).verworfen).toEqual([]);
      expect((await finde("Salz"))?.haken).toBeNull();
    });

    it("freie Einträge: doppelt gesendet nur einmal, Entferntes kommt nicht zurück", async () => {
      const brot = { art: "frei", id: "kennung-brot-1", text: "Brot", geschaeftId: rewe, kennung: "geraet-a.900", stempel: Date.now() };
      await Promise.all([sende(brot), sende(brot), sende(brot)]);
      expect(await finde("Brot")).toMatchObject({ schluessel: "frei:kennung-brot-1", soll: null, geschaeftId: rewe });
      await sende(haken("frei:kennung-brot-1", { menge: null }));
      expect((await finde("Brot"))?.haken).not.toBeNull();
      await nimmVonListe(editor, "frei:kennung-brot-1");
      const antwort = await sende(brot, haken("frei:kennung-brot-1"));
      expect([antwort.verworfen.map((v) => v.grund), antwort.liste.eintraege.map((e) => e.name)]).toEqual([["steht nicht mehr auf der Liste"], ["Salz"]]);
    });

    it("Unlesbares und Verschwundenes hält den Rest nicht auf", async () => {
      const antwort = await sende({ kennung: "x", art: "quatsch" }, haken("gegenstand:weg"), haken(salz, { geschaeftId: "weg" }), haken(salz, { menge: "2" }));
      expect(antwort.verworfen).toHaveLength(3);
      expect((await finde("Salz"))?.haken?.menge).toBe("2");
    });
  });

  describe("Einbuchen", () => {
    const exemplare = async (id: string) => (await db.exemplar.findMany({ where: { gegenstandId: id }, orderBy: { erstelltAm: "asc" } })).map((e) => [e.menge.toFixed(), e.ablaufAm?.toISOString().slice(0, 10) ?? null]);

    it("von der Liste: Haken werden Zeilen mit üblichem Ort, danach erledigt, der Rest bleibt Bedarf", async () => {
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "Milch", mindestbestand: "6" });
      const a = await gegenstand("Milch A", "1", { gruppeId, geschaeftIds: lidl });
      const b = await gegenstand("Käse", "0", { mindestbestand: "1", geschaeftIds: rewe });
      await sende(haken(`gruppe:${gruppeId}`, { sorteId: a.id, menge: "2.5", geschaeftId: lidl }), haken(`gegenstand:${b.id}`, { geschaeftId: rewe }));
      await sende({ art: "frei", id: "kennung-brot", text: "Brot", geschaeftId: null, kennung: "geraet-a.900", stempel: Date.now() }, haken("frei:kennung-brot", { menge: null, geschaeftId: lidl }));
      const [{ id }, zweiter] = await Promise.all([starteEinkauf(editor, lidl), starteEinkauf(editor, lidl)]);
      expect(zweiter.id).toBe(id);
      const e = await ladeEinkauf(editor, id);
      expect(e).toMatchObject({ stand: "ENTWURF", datum: heuteInBerlin(), geschaeft: { name: "Lidl" } });
      expect(e.zeilen.map((z) => [z.text, z.menge, z.ort, z.postenArt])).toEqual([["Brot", null, "", "frei"], ["Milch A", "2.5", `raum:${keller}`, "gruppe"]]);
      expect(await bucheEinkauf(editor, id, e.version, { geschaeftId: lidl, zeilen: zurueck(e) })).toEqual({ id, waren: 1 });
      expect(await bestand(a.id)).toBe("3.5");
      expect((await liste()).map((x) => [x.name, x.soll, x.haken !== null])).toEqual([["Käse", "1", true], ["Milch", "2.5", false]]);
      expect((await listeEinkaeufe(editor)).eintraege).toMatchObject([{ geschaeft: { name: "Lidl" }, zurueckgenommen: false, waren: [{ text: "Brot" }, { text: "Milch A", menge: "2.5" }] }]);
    });

    it("Entwurf fortsetzen: neue Haken kommen dazu, aufgehobene gehen, eigene Änderungen bleiben", async () => {
      const [a, b, c] = await Promise.all(["A", "B", "C"].map((n) => gegenstand(n, "0", { mindestbestand: "1" })));
      await sende(haken(`gegenstand:${a.id}`), haken(`gegenstand:${b.id}`));
      const { id } = await starteEinkauf(editor, lidl);
      const e = await ladeEinkauf(editor, id);
      const { version } = await speichereEinkauf(editor, id, e.version, { geschaeftId: lidl, zeilen: [{ ...zurueck(e)[0], menge: "7", ablaufAm: "2027-03-01" }, zurueck(e)[1], { text: "Extra", gegenstandId: c.id, menge: "2" }] });
      await expect(speichereEinkauf(editor, id, e.version, { zeilen: [] })).rejects.toThrow(KonfliktFehler);
      await sende(haken(`gegenstand:${b.id}`, null), haken(`gegenstand:${c.id}`));
      await starteEinkauf(editor, lidl);
      const neu = await ladeEinkauf(editor, id);
      expect(neu.version).toBe(version + 1);
      expect(neu.zeilen.map((z) => [z.text, z.menge, z.ablaufAm])).toEqual([["A", "7", "2027-03-01"], ["Extra", "2", null], ["C", "1", null]]);
      await verwirfEinkauf(editor, id);
      expect((await finde("A"))?.haken).not.toBeNull();
    });

    it("genau einmal, auch gleichzeitig und wiederholt", async () => {
      const { id: g } = await gegenstand("Nudeln", "1");
      const zeilen = [zeile(g, "3")];
      const { id } = await legeEinkaufAn(editor, { zeilen });
      const ergebnisse = await Promise.all([1, 2, 3, 4].map(() => bucheEinkauf(editor, id, 1, { zeilen })));
      expect(ergebnisse).toEqual(Array(4).fill({ id, waren: 1 }));
      expect(await bestand(g)).toBe("4");
      await expect(speichereEinkauf(editor, id, 2, { zeilen })).rejects.toThrow("schon eingebucht");
      await expect(verwirfEinkauf(editor, id)).rejects.toThrow(RegelFehler);
    });

    it("zwei Einkäufe derselben Waren zugleich blockieren sich nicht und zählen beide", async () => {
      const [a, b] = await Promise.all([gegenstand("A", "0", { mindestbestand: "9" }), gegenstand("B", "0", { mindestbestand: "9" })]);
      for (let runde = 1; runde <= 4; runde++) {
        await Promise.all([kaufe(zeile(a.id, "1"), zeile(b.id, "1")), kaufe(zeile(b.id, "1"), zeile(a.id, "1")), sende(haken(`gegenstand:${a.id}`)), sende(haken(`gegenstand:${b.id}`))]);
        expect([await bestand(a.id), await bestand(b.id)]).toEqual([String(runde * 2), String(runde * 2)]);
      }
    });

    it("vorhandenes Exemplar bei gleichem Ort und Ablauf, leeres immer, sonst ein neues", async () => {
      const { id } = await gegenstand("Milch", "2");
      await kaufe(zeile(id, "1.25"));
      expect(await exemplare(id)).toEqual([["3.25", null]]);
      await kaufe(zeile(id, "1", { ablaufAm: "2027-01-10" }));
      await kaufe(zeile(id, "2", { ablaufAm: "2027-01-10" }));
      expect(await exemplare(id)).toEqual([["3.25", null], ["3", "2027-01-10"]]);
      const leer = (await db.exemplar.findMany({ where: { gegenstandId: id, ablaufAm: { not: null } } }))[0];
      await bucheMenge(editor, leer.id, "-3");
      await kaufe(zeile(id, "4", { ablaufAm: "2027-02-20" }));
      expect(await exemplare(id)).toEqual([["3.25", null], ["4", "2027-02-20"]]);
      await kaufe(zeile(id, "1", { ort: "" }));
      expect(await exemplare(id)).toHaveLength(3);
    });

    it.each([
      ["Seriennummer", { seriennummer: "S1" }],
      ["Kaufdatum", { kaufdatum: new Date("2026-01-01") }],
      ["Garantie", { garantieBis: new Date("2028-01-01") }],
      ["defekt", { zustand: "DEFEKT" as const }],
      ["ausgebucht", { ausgebuchtAm: new Date() }],
    ])("Exemplar mit eigenen Angaben bleibt unberührt: %s", async (_, daten) => {
      const { id, exemplarId } = await gegenstand("Akku", "1");
      await db.exemplar.update({ where: { id: exemplarId }, data: daten });
      await kaufe(zeile(id, "1", { ort: `raum:${keller}` }));
      expect(await exemplare(id)).toEqual([["1", null], ["1", null]]);
    });

    it("verliehenes Exemplar bleibt unberührt", async () => {
      const { id, exemplarId } = await gegenstand("Akku", "1");
      await db.verleih.create({ data: { exemplarId, an: "Ben", verliehenAm: new Date("2026-12-01") } });
      await kaufe(zeile(id, "1"));
      expect(await exemplare(id)).toHaveLength(2);
    });

    it("fehlt etwas, wird nichts gebucht und die Zeile genannt", async () => {
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "Milch", mindestbestand: "6" });
      const a = await gegenstand("Milch A", "0", { gruppeId });
      await sende(haken(`gruppe:${gruppeId}`, { sorteId: null }));
      const { id } = await starteEinkauf(editor, null);
      const e = await ladeEinkauf(editor, id);
      expect(e.zeilen).toMatchObject([{ text: "Milch", gegenstand: null, sorten: [{ id: a.id }], problem: "Bitte eine Sorte wählen." }]);
      const zeilen = [zeile(a.id, "1"), ...e.zeilen];
      await expect(bucheEinkauf(editor, id, 1, { zeilen })).rejects.toMatchObject({ feldFehler: { "zeilen.1.gegenstandId": "Bitte eine Sorte wählen." } });
      await expect(bucheEinkauf(editor, id, 1, { zeilen: [zeile(a.id, "")] })).rejects.toMatchObject({ feldFehler: { "zeilen.0.menge": "Bitte eine Menge angeben." } });
      await expect(bucheEinkauf(editor, id, 1, { zeilen: [] })).rejects.toThrow(RegelFehler);
      expect([await bestand(a.id), (await ladeEinkauf(editor, id)).stand]).toEqual(["0", "ENTWURF"]);
    });

    it("Zeilen beliebiger Herkunft: Zuordnung über den Namen, Vorschläge für Unbekanntes", async () => {
      const { id } = await gegenstand("Spaghetti");
      const geprueft = await pruefeEinkauf(editor, { zeilen: [{ text: "SPAGHETTI", menge: "2" }, { text: "Spaghett", menge: "1" }] });
      expect(geprueft).toMatchObject([{ gegenstand: { id }, ort: `raum:${keller}`, vorschlaege: [] }, { gegenstand: null, vorschlaege: [{ id }] }]);
    });

    it("üblicher Ort: letzter Kauf, dann Sorten derselben Gruppe", async () => {
      const kueche = `raum:${(await legeRaumAn(editor, { name: "Küche" })).id}`;
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "Milch" });
      const a = await gegenstand("Milch A", "1", { gruppeId });
      const b = await gegenstand("Milch B", "0", { gruppeId, ort: "" });
      await kaufe(zeile(a.id, "1", { ort: kueche }));
      expect((await pruefeEinkauf(editor, { zeilen: [zeile(a.id, "1"), zeile(b.id, "1")] })).map((z) => z.ort)).toEqual([kueche, kueche]);
    });
  });

  describe("Zurücknehmen", () => {
    const zustand = async () => ({
      exemplare: (await db.exemplar.findMany({ orderBy: { id: "asc" } })).map((e) => [e.id, e.menge.toFixed(), e.ablaufAm]),
      liste: await liste(),
    });

    it("stellt Mengen, Ablauf, Exemplare und Haken wieder her; zweimal ändert nichts", async () => {
      const a = await gegenstand("Milch", "0", { mindestbestand: "4", ablaufAm: "2026-12-01" });
      const b = await gegenstand("Kekse", "2");
      await sende(haken(`gegenstand:${a.id}`, { menge: "3" }));
      const vorher = await zustand();
      const { id } = await starteEinkauf(editor, null);
      const e = await ladeEinkauf(editor, id);
      // Dieselbe Ware zweimal, dazu ein neues Exemplar
      const zeilen = [{ ...zurueck(e)[0], ablaufAm: "2027-01-05" }, zeile(a.id, "1", { ablaufAm: "2027-01-05" }), zeile(b.id, "1"), zeile(b.id, "1", { ablaufAm: "2027-05-05" })];
      await bucheEinkauf(editor, id, e.version, { zeilen });
      expect([await bestand(a.id), await bestand(b.id), await db.exemplar.count()]).toEqual(["4", "4", 3]);
      await Promise.all([nimmEinkaufZurueck(editor, id), nimmEinkaufZurueck(editor, id)]);
      expect(await zustand()).toEqual(vorher);
      expect((await listeEinkaeufe(editor)).eintraege[0].zurueckgenommen).toBe(true);
      await expect(bucheEinkauf(editor, id, e.version, { zeilen })).rejects.toThrow("zurückgenommen");
    });

    it("mehrere Einkäufe nacheinander, der neueste zuerst", async () => {
      const { id } = await gegenstand("Nudeln", "1");
      const [erster, zweiter] = [await kaufe(zeile(id, "2")), await kaufe(zeile(id, "4"))];
      await expect(nimmEinkaufZurueck(editor, erster)).rejects.toThrow("wurde seitdem verändert");
      await nimmEinkaufZurueck(editor, zweiter);
      await nimmEinkaufZurueck(editor, erster);
      expect(await bestand(id)).toBe("1");
    });

    it.each<[string, (exemplarId: string, gegenstandId: string) => Promise<unknown>, string]>([
      ["Menge gebucht", (e) => bucheMenge(editor, e, "-1"), "wurde seitdem verändert"],
      ["ausgebucht", (e) => bucheAus(editor, e, 2), "wurde seitdem verändert"],
      ["verliehen", (exemplarId) => db.verleih.create({ data: { exemplarId, an: "Ben", verliehenAm: new Date("2026-12-01") } }), "ist verliehen"],
      ["gelöscht", (id) => db.exemplar.delete({ where: { id } }), "ist nicht mehr da"],
    ])("abgelehnt, wenn inzwischen %s; nichts halb", async (_, aendere, meldung) => {
      const a = await gegenstand("A", "1");
      const b = await gegenstand("B", "1");
      const id = await kaufe(zeile(a.id, "2"), zeile(b.id, "2"));
      await aendere(b.exemplarId, b.id);
      await expect(nimmEinkaufZurueck(editor, id)).rejects.toThrow(meldung);
      expect([await bestand(a.id), (await ladeEinkauf(editor, id)).stand]).toEqual(["3", "GEBUCHT"]);
    });

    it("ein inzwischen neuer Posten bleibt der einzige offene", async () => {
      const { id: g } = await gegenstand("Salz", "0");
      await setzeAufListe(editor, `gegenstand:${g}`, { menge: "1" });
      const id = await kaufe(zeile(g, "1"));
      expect(await liste()).toEqual([]);
      await setzeAufListe(editor, `gegenstand:${g}`, { menge: "5" });
      await nimmEinkaufZurueck(editor, id);
      expect(await kurz()).toEqual([["Salz", "5"]]);
    });
  });

  describe("Gruppen", () => {
    it("zusammenlegen: Gegenstände, Mindestbestand und Posten ziehen um", async () => {
      const [a, b] = [await legeGruppeAn(editor, { name: "Milch", mindestbestand: "2" }), await legeGruppeAn(editor, { name: "Mlich" })];
      const { id } = await gegenstand("Milch A", "0", { gruppeId: a.id });
      await setzeAufListe(editor, `gruppe:${a.id}`, { menge: "5" });
      await expect(legeGruppenZusammen(admin, a.id, a.id)).rejects.toThrow(EingabeFehler);
      await legeGruppenZusammen(admin, a.id, b.id);
      expect((await ladeGegenstand(editor, id)).gruppe?.name).toBe("Mlich");
      expect((await listeGruppen(editor)).eintraege).toMatchObject([{ name: "Mlich", mindestbestand: "2", verwendet: 1 }]);
      expect(await kurz()).toEqual([["Mlich", "5"]]);
    });

    it("beide auf der Liste: ein Posten bleibt", async () => {
      const [a, b] = [await legeGruppeAn(editor, { name: "A" }), await legeGruppeAn(editor, { name: "B" })];
      await setzeAufListe(editor, `gruppe:${a.id}`, { menge: "5" });
      await setzeAufListe(editor, `gruppe:${b.id}`, { menge: "2" });
      await legeGruppenZusammen(admin, a.id, b.id);
      expect(await kurz()).toEqual([["B", "2"]]);
    });

    it("abgelehnt bei verschiedenen Einheiten und Mindestbestand; nichts geändert", async () => {
      const [a, b] = [await legeGruppeAn(editor, { name: "Milch", mindestbestand: "2" }), await legeGruppeAn(editor, { name: "Sahne" })];
      const liter = await legeEinheitAn(editor, { name: "Testmaß" });
      const m = await gegenstand("Milch A", "0", { gruppeId: a.id });
      await gegenstand("Sahne A", "0", { gruppeId: b.id, einheitId: liter.id });
      await expect(legeGruppenZusammen(admin, a.id, b.id)).rejects.toThrow("Zusammenlegen geht nicht");
      expect((await ladeGegenstand(editor, m.id)).gruppe?.name).toBe("Milch");
      await aktualisiereGruppe(editor, a.id, 1, { name: "Milch", mindestbestand: "" });
      await legeGruppenZusammen(admin, a.id, b.id);
      expect(await db.artikelgruppe.count()).toBe(1);
    });

    it("300 Gruppen: seitenweise, mit Suche, Unbenutzte erkennbar", async () => {
      await db.artikelgruppe.createMany({ data: Array.from({ length: 300 }, (_, i) => ({ name: `Gruppe ${i + 1}` })) });
      const { id: gruppeId } = await legeGruppeAn(editor, { name: "Käse" });
      await gegenstand("Gouda", "0", { gruppeId });
      expect(await listeGruppen(editor, { seite: "99" })).toMatchObject({ gesamt: 301, insgesamt: 301, unbenutzt: 300, seite: 16 });
      expect((await listeGruppen(editor, { suche: "kaese" })).eintraege).toMatchObject([{ name: "Käse", verwendet: 1 }]);
      expect((await listeGruppen(editor, { suche: "käse", nurUnbenutzte: true })).gesamt).toBe(0);
    });
  });

  it("neues Exemplar deckt den Bedarf ohne Einkauf", async () => {
    const { id } = await gegenstand("Salz", "0", { mindestbestand: "1" });
    await sende(haken(`gegenstand:${id}`));
    await legeExemplarAn(editor, id, { menge: "1", ort: "" });
    expect(await db.einkaufsposten.count({ where: { abgehakt: true } })).toBe(0);
  });
});
