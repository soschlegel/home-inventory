// Rechte und Versionen aller Dienste als Tabelle. Wer eine Dienstfunktion hinzufügt, muss sie hier eintragen, sonst schlägt der
// Test fehl. Hilfen, die niemand direkt aufruft, liegen in `intern/` und in `gemeinsam.ts`.

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { KonfliktFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur, Rolle } from "@/server/access/regeln";
import { db } from "@/server/db";
import { pdf } from "@/server/test-dateien";
import { akteur, hatTestDatenbank, mitFrischerDatenbank } from "@/server/test-hilfe";
import * as anhaenge from "./anhaenge";
import * as einkaeufe from "./einkaeufe";
import * as einkaufsliste from "./einkaufsliste";
import * as exemplare from "./exemplare";
import * as gegenstaende from "./gegenstaende";
import * as geschaefte from "./geschaefte";
import * as lagerorte from "./lagerorte";
import * as listen from "./listen";
import * as raeume from "./raeume";
import * as standorte from "./standorte";
import * as uebersicht from "./uebersicht";
import * as zugang from "./zugang";

const MINDESTENS: Record<string, Record<string, Rolle>> = {
  anhaenge: {
    ladeAnhangDatei: "VIEWER",
    ladeAnhangVorschau: "VIEWER",
    legeAnhangAn: "EDITOR",
    aktualisiereAnhang: "EDITOR",
    setzeHauptfoto: "EDITOR",
    sortiereAnhaenge: "EDITOR",
    loescheAnhang: "ADMIN",
  },
  einkaeufe: {
    ladeEinkauf: "VIEWER",
    listeEinkaeufe: "VIEWER",
    pruefeEinkauf: "EDITOR",
    legeEinkaufAn: "EDITOR",
    starteEinkauf: "EDITOR",
    speichereEinkauf: "EDITOR",
    bucheEinkauf: "EDITOR",
    nimmEinkaufZurueck: "EDITOR",
    verwirfEinkauf: "EDITOR",
  },
  einkaufsliste: {
    ladeEinkaufsliste: "VIEWER",
    sucheFuerListe: "VIEWER",
    wendeAenderungenAn: "EDITOR",
    setzeAufListe: "EDITOR",
    nimmVonListe: "EDITOR",
  },
  exemplare: {
    legeExemplarAn: "EDITOR",
    aktualisiereExemplar: "EDITOR",
    bucheMenge: "EDITOR",
    lagereUm: "EDITOR",
    nimmUmlagernZurueck: "EDITOR",
    bucheAus: "EDITOR",
    holeZurueck: "EDITOR",
    loescheExemplar: "ADMIN",
  },
  gegenstaende: {
    ladeGegenstand: "VIEWER",
    listeGegenstaende: "VIEWER",
    findeAehnliche: "VIEWER",
    ladeFormularListen: "VIEWER",
    erfasseGegenstand: "EDITOR",
    legeGegenstandAn: "EDITOR",
    aktualisiereGegenstand: "EDITOR",
    loescheGegenstand: "ADMIN",
  },
  geschaefte: { listeGeschaefte: "VIEWER", legeGeschaeftAn: "EDITOR", aktualisiereGeschaeft: "EDITOR", setzeGeschaefte: "EDITOR", loescheGeschaeft: "ADMIN" },
  lagerorte: {
    ladeOrte: "VIEWER",
    ladeLagerort: "VIEWER",
    ladeInhalt: "VIEWER",
    legeLagerortAn: "EDITOR",
    aktualisiereLagerort: "EDITOR",
    haengeLagerortUm: "EDITOR",
    loescheLagerort: "ADMIN",
  },
  listen: {
    ladeListen: "VIEWER",
    listeGruppen: "VIEWER",
    legeEinheitAn: "EDITOR",
    aktualisiereEinheit: "EDITOR",
    loescheEinheit: "ADMIN",
    legeArtAn: "EDITOR",
    aktualisiereArt: "EDITOR",
    loescheArt: "ADMIN",
    legeGruppeAn: "EDITOR",
    aktualisiereGruppe: "EDITOR",
    loescheGruppe: "ADMIN",
    legeGruppenZusammen: "ADMIN",
  },
  raeume: { ladeRaum: "VIEWER", legeRaumAn: "EDITOR", aktualisiereRaum: "EDITOR", loescheRaum: "ADMIN" },
  standorte: { listeStandorte: "VIEWER", legeStandortAn: "EDITOR", aktualisiereStandort: "EDITOR", loescheStandort: "ADMIN" },
  zugang: { listeZugaenge: "ADMIN", gibFrei: "ADMIN", aendereRolle: "ADMIN", entzieheZugang: "ADMIN" },
  uebersicht: { ladeStart: "VIEWER", suche: "VIEWER", sucheAblegbare: "VIEWER" },
};

const DATEIEN = readdirSync(join(process.cwd(), "src", "server", "dienste"))
  .filter((d) => d.endsWith(".ts") && !d.endsWith(".test.ts") && d !== "gemeinsam.ts")
  .map((d) => d.replace(/\.ts$/, ""));

type Dienst = (akteur: Akteur, ...rest: unknown[]) => Promise<unknown>;
const MODULE: Record<string, object> = { anhaenge, einkaeufe, einkaufsliste, exemplare, gegenstaende, geschaefte, lagerorte, listen, raeume, standorte, uebersicht, zugang };
const dienste = new Map(
  Object.entries(MODULE).map(([datei, modul]) => [datei, Object.fromEntries(Object.entries(modul).filter(([, wert]) => typeof wert === "function")) as Record<string, Dienst>]),
);

describe.skipIf(!hatTestDatenbank)("Rechte je Dienst", () => {
  mitFrischerDatenbank();

  it("jede Dienstfunktion steht in der Tabelle", () => {
    expect(Object.keys(MINDESTENS).sort()).toEqual(DATEIEN.sort());
    expect(Object.keys(MODULE).sort()).toEqual(DATEIEN.sort());
    for (const [datei, funktionen] of dienste) expect(Object.keys(funktionen).sort(), datei).toEqual(Object.keys(MINDESTENS[datei]).sort());
  });

  it("was anlegt, ändert oder löscht, verlangt das passende Recht", () => {
    const { zugang: verwaltung, ...rest } = MINDESTENS;
    expect(new Set(Object.values(verwaltung))).toEqual(new Set(["ADMIN"]));
    for (const [name, rolle] of Object.values(rest).flatMap((f) => Object.entries(f))) {
      // Zusammenlegen löscht eine Gruppe.
      if (/^loesche|Zusammen$/.test(name)) expect(rolle, name).toBe("ADMIN");
      else if (!/^(lade|liste|finde|suche)/.test(name)) expect(rolle, name).toBe("EDITOR");
    }
  });

  const alle = Object.entries(MINDESTENS).flatMap(([datei, f]) => Object.entries(f).map(([name, rolle]) => ({ datei, name, rolle })));
  it.each(alle)("$datei.$name ab $rolle", async ({ datei, name, rolle }) => {
    const dienst = dienste.get(datei)![name];
    const ROLLEN: Rolle[] = ["VIEWER", "EDITOR", "ADMIN"];
    // Eine unbekannte Rolle darf gar nichts, auch nicht lesen.
    await expect(dienst(akteur("GAST" as Rolle))).rejects.toThrow(VerbotenFehler);
    for (const r of ROLLEN) {
      // Ohne weitere Angaben scheitert ein erlaubter Aufruf an der Eingabe, nie am Recht.
      const fehler = await dienst(akteur(r), "gibt-es-nicht", 1, {}).then(
        () => null,
        (f: unknown) => f,
      );
      if (ROLLEN.indexOf(r) < ROLLEN.indexOf(rolle)) expect(fehler, r).toBeInstanceOf(VerbotenFehler);
      else expect(fehler, r).not.toBeInstanceOf(VerbotenFehler);
    }
    expect(await db.auditLog.count()).toBe(0);
  });
});

describe.skipIf(!hatTestDatenbank)("Basisversion", () => {
  mitFrischerDatenbank();
  const editor = akteur("EDITOR");

  /** Je Funktion mit Basisversion: Ziel anlegen und einmal ändern. */
  const FAELLE: Record<string, () => Promise<{ id: string; aendern: (id: string, version: unknown) => Promise<unknown> }>> = {
    aktualisiereStandort: async () => ({ id: "standort-zuhause", aendern: (id, v) => standorte.aktualisiereStandort(editor, id, v, { name: "Haus" }) }),
    aktualisiereRaum: async () => ({ ...(await raeume.legeRaumAn(editor, { name: "Keller" })), aendern: (id, v) => raeume.aktualisiereRaum(editor, id, v, { name: "Bad" }) }),
    aktualisiereLagerort: async () => ({ id: await lagerort(), aendern: (id, v) => lagerorte.aktualisiereLagerort(editor, id, v, { name: "Fach" }) }),
    haengeLagerortUm: async () => {
      const ziele = [await raeume.legeRaumAn(editor, { name: "A" }), await raeume.legeRaumAn(editor, { name: "B" })];
      return { id: await lagerort(), aendern: (id, v) => lagerorte.haengeLagerortUm(editor, id, v, `raum:${ziele[v === 1 ? 0 : 1].id}`) };
    },
    aktualisiereEinheit: async () => ({ id: "einheit-g", aendern: (id, v) => listen.aktualisiereEinheit(editor, id, v, { name: "Gramm" }) }),
    aktualisiereArt: async () => ({ id: "art-fach", aendern: (id, v) => listen.aktualisiereArt(editor, id, v, { name: "Boden" }) }),
    aktualisiereGruppe: async () => ({ ...(await listen.legeGruppeAn(editor, { name: "G" })), aendern: (id, v) => listen.aktualisiereGruppe(editor, id, v, { name: "H" }) }),
    aktualisiereGeschaeft: async () => ({ ...(await geschaefte.legeGeschaeftAn(editor, { name: "Lidl" })), aendern: (id, v) => geschaefte.aktualisiereGeschaeft(editor, id, v, { name: "LIDL" }) }),
    speichereEinkauf: async () => ({ ...(await einkaeufe.starteEinkauf(editor, null)), aendern: (id, v) => einkaeufe.speichereEinkauf(editor, id, v, { zeilen: [] }) }),
    bucheEinkauf: async () => ({
      ...(await einkaeufe.starteEinkauf(editor, null)),
      aendern: (id, v) => einkaeufe.bucheEinkauf(editor, id, v, { zeilen: [{ text: "Brot" }] }).then(() => db.einkauf.update({ where: { id }, data: { stand: "ENTWURF" } })),
    }),
    aktualisiereGegenstand: async () => ({
      id: (await gegenstand()).id,
      aendern: (id, v) => gegenstaende.aktualisiereGegenstand(editor, id, v, { name: "Zange", einheitId: "einheit-stueck" }),
    }),
    aktualisiereExemplar: async () => ({ id: (await gegenstand()).exemplarId, aendern: (id, v) => exemplare.aktualisiereExemplar(editor, id, v, { menge: "2" }) }),
    aktualisiereAnhang: async () => ({
      ...(await anhaenge.legeAnhangAn(editor, `gegenstand:${(await gegenstand()).id}`, { inhalt: pdf(), dateiname: "a.pdf" })),
      aendern: (id, v) => anhaenge.aktualisiereAnhang(editor, id, v, { titel: "Anleitung" }),
    }),
    aendereRolle: async () => ({
      ...(await zugang.gibFrei(akteur("ADMIN"), { email: "neu@example.net", rolle: "VIEWER" })),
      aendern: (id, v) => zugang.aendereRolle(akteur("ADMIN"), id, v, { rolle: "EDITOR" }),
    }),
    lagereUm: async () => {
      const ort = await lagerort();
      return { id: (await gegenstand()).exemplarId, aendern: (id, v) => exemplare.lagereUm(editor, id, v, { ort: v === 1 ? `lagerort:${ort}` : "" }) };
    },
    bucheAus: async () => ({ id: (await gegenstand()).exemplarId, aendern: (id, v) => exemplare.bucheAus(editor, id, v).then(() => db.exemplar.update({ where: { id }, data: { ausgebuchtAm: null } })) }),
    holeZurueck: async () => {
      const { exemplarId: id } = await gegenstand();
      await db.exemplar.update({ where: { id }, data: { ausgebuchtAm: new Date() } });
      return { id, aendern: (e, v) => exemplare.holeZurueck(editor, e, v).then(() => db.exemplar.update({ where: { id }, data: { ausgebuchtAm: new Date() } })) };
    },
  };
  const lagerort = async () =>
    (await lagerorte.legeLagerortAn(editor, { name: "Regal", liegtIn: `raum:${(await raeume.legeRaumAn(editor, { name: "Keller" })).id}` })).id;
  const gegenstand = () => gegenstaende.erfasseGegenstand(editor, { name: "Hammer", einheitId: "einheit-stueck", menge: "5", ort: "" });

  it("jede Funktion mit Basisversion hat einen Fall", async () => {
    const mitVersion = [...dienste.values()].flatMap((f) => Object.entries(f).filter(([, dienst]) => /\bbaseVersion\b/.test(dienst.toString())).map(([name]) => name));
    expect(mitVersion.sort()).toEqual(Object.keys(FAELLE).sort());
  });

  it.each(Object.keys(FAELLE))("%s: veraltet → Konflikt, unbekannt → nicht gefunden, fehlend → Eingabefehler", async (name) => {
    const { id, aendern } = await FAELLE[name]();
    await expect(aendern("gibt-es-nicht", 1)).rejects.toThrow(NichtGefundenFehler);
    await expect(aendern(id, undefined)).rejects.toMatchObject({ status: 400 });
    await aendern(id, 1);
    await expect(aendern(id, 1)).rejects.toThrow(KonfliktFehler);
    await aendern(id, "2");
  });
});
