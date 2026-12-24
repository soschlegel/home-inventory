import { describe, expect, it } from "vitest";
import { legeAuf, neuerHaken, ordneEin, reiheEin, sichtFuer, type Aenderung, type ListenEintrag } from "./einkauf";

const sorte = (id: string, ...geschaefte: string[]) => ({ id, name: id, einheit: { name: "Stück", mehrzahl: null }, geschaefte });
const eintrag = (id: string, mehr: Partial<ListenEintrag> = {}): ListenEintrag => ({
  schluessel: `gegenstand:${id}`, art: "gegenstand", id, name: id, einheit: null, soll: "2", bedarf: null, vonHand: false, geschaeftId: null, sorten: [sorte(id)], haken: null, ...mehr,
});
const LISTE = [
  eintrag("nurLidl", { sorten: [sorte("a", "lidl")] }),
  eintrag("milch", { art: "gruppe", sorten: [sorte("b", "rewe"), sorte("a", "lidl"), sorte("c")] }),
  eintrag("nurRewe", { sorten: [sorte("a", "rewe")] }),
  eintrag("ohne"),
  eintrag("frei", { art: "frei", soll: null, sorten: [] }),
  eintrag("freiLidl", { art: "frei", soll: null, sorten: [], geschaeftId: "lidl" }),
  eintrag("freiRewe", { art: "frei", soll: null, sorten: [], geschaeftId: "rewe" }),
  eintrag("fest", { geschaeftId: "lidl", sorten: [sorte("a", "rewe")] }),
];
const ids = (geschaeft: string | null, liste = LISTE) => {
  const { abschnitte, woanders, offen } = sichtFuer(liste, geschaeft);
  return { ...Object.fromEntries(Object.entries(abschnitte).map(([a, e]) => [a, e.map((x) => x.eintrag.id)])), woanders, offen };
};

describe("Sicht je Geschäft", () => {
  it("nur hier, auch woanders, frei, ohne Geschäft; nur woanders wird gezählt", () => {
    expect(ids("lidl")).toEqual({ hier: ["nurLidl", "fest"], auch: ["milch"], frei: ["freiLidl", "frei"], ohne: ["ohne"], erledigt: [], woanders: 2, offen: 6 });
    expect(ids("aldi")).toEqual({ hier: [], auch: [], frei: ["frei"], ohne: ["ohne"], erledigt: [], woanders: 6, offen: 2 });
    expect(ids(null)).toMatchObject({ hier: ["nurLidl", "milch", "nurRewe", "fest"], auch: [], ohne: ["ohne"], woanders: 0, offen: 8 });
  });

  it("je Gruppe nur die dortigen Sorten, vorbelegt mit der ersten", () => {
    const milch = sichtFuer(LISTE, "lidl").abschnitte.auch[0];
    expect([milch.sorten.map((s) => s.id), milch.auchBei]).toEqual([["a"], ["rewe"]]);
    expect(neuerHaken(milch.eintrag, "lidl")).toEqual({ sorteId: "a", menge: "2", geschaeftId: "lidl" });
    expect(neuerHaken(milch.eintrag, null).sorteId).toBe("b");
  });

  it("Abgehaktes gilt überall als erledigt; was es hier nicht gibt, steht nur bei seinem Geschäft", () => {
    const haken = { sorteId: null, menge: "1", geschaeftId: "lidl" };
    const liste = LISTE.map((e) => ({ ...e, haken }));
    expect(ids("lidl", liste)).toMatchObject({ offen: 0, woanders: 0, erledigt: LISTE.map((e) => e.id) });
    expect(ids("rewe", liste)).toMatchObject({ offen: 0, woanders: 0, erledigt: ["milch", "nurRewe", "ohne", "frei", "freiRewe"] });
  });
});

describe("Nachgesendete Änderungen", () => {
  const alt = { kennung: "geraet-b.500", stand: new Date(10_000) };
  it.each([
    ["dieselbe noch einmal", "geraet-b.500", 99_999, "doppelt"],
    ["älter als der Stand eines anderen Geräts", "geraet-a.900", 9_999, "veraltet"],
    ["neuer", "geraet-a.900", 10_001, "gilt"],
    ["gleiches Gerät, später, Uhrabgleich schwankt", "geraet-b.501", 9_000, "gilt"],
    ["gleiches Gerät, überholt", "geraet-b.499", 11_000, "veraltet"],
  ])("%s", (_, kennung, stempel, erwartet) => expect(ordneEin({ kennung, stempel }, alt)).toBe(erwartet));
  it("ohne früheren Stand gilt alles", () => expect(ordneEin({ kennung: "a.1", stempel: 1 }, { kennung: null, stand: null })).toBe("gilt"));
});

describe("Noch nicht gesendet", () => {
  const haken = { sorteId: null, menge: "1", geschaeftId: null };
  const a = (nr: number, daten: object) => ({ kennung: `g.${nr}`, stempel: nr, ...daten }) as Aenderung;
  const frei = a(1, { art: "frei", id: "neu", text: "Brot", geschaeftId: null });

  it("liegt über der Liste, auch der Haken an einem noch nicht gesendeten freien Eintrag", () => {
    const liste = legeAuf([eintrag("salz")], [frei, a(2, { art: "haken", schluessel: "frei:neu", haken }), a(3, { art: "haken", schluessel: "gegenstand:salz", haken }), a(4, { art: "haken", schluessel: "gegenstand:weg", haken })]);
    expect(liste.map((e) => [e.name, e.haken !== null])).toEqual([["Brot", true], ["salz", true]]);
    // Steht er schon beim Server, erscheint er nicht doppelt.
    expect(legeAuf(liste, [frei])).toHaveLength(2);
  });

  it("je Posten bleibt nur der letzte Haken", () => {
    const offen = [frei, a(2, { art: "haken", schluessel: "x", haken }), a(3, { art: "haken", schluessel: "y", haken })];
    expect(reiheEin(offen, a(4, { art: "haken", schluessel: "x", haken: null })).map((x) => x.kennung)).toEqual(["g.1", "g.3", "g.4"]);
  });
});
