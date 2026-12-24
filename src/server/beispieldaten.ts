// Ein glaubwürdiger Beispiel-Haushalt für die Entwicklung. Alle Einträge haben feste Ids („bsp-…“): Ein zweiter Lauf setzt sie
// auf den Anfang zurück, statt sie zu verdoppeln; alles andere bleibt unberührt.

import { alsDatum, heuteInBerlin } from "@/lib/datum";
import { haengeBeispielbilderAn } from "@/server/beispielbilder";
import { db, type Tx } from "@/server/db";

export function darfBeispieldaten(url: string | undefined): boolean {
  return /\/[^/?]+_dev(\?|$)/.test(url ?? "");
}

const RAEUME: [id: string, name: string, symbol: string, etage: string][] = [
  ["kueche", "Küche", "cooking-pot", "Erdgeschoss"],
  ["wohnen", "Wohnzimmer", "sofa", "Erdgeschoss"],
  ["arbeiten", "Arbeitszimmer", "lamp-desk", "Obergeschoss"],
  ["bad", "Bad", "bath", "Obergeschoss"],
  ["keller", "Keller", "warehouse", "Untergeschoss"],
  ["garage", "Garage", "car", ""],
];

/** Eltern vor Kindern */
const LAGERORTE: [id: string, name: string, art: string, liegtIn: string, beschreibung?: string][] = [
  ["hochschrank", "Hochschrank", "schrank", "kueche"],
  ["vorrat", "Vorratsfach oben", "fach", "hochschrank"],
  ["konserven", "Konservenfach", "fach", "hochschrank"],
  ["kuehlschrank", "Kühlschrank", "sonstiges", "kueche"],
  ["gewuerze", "Gewürzschublade", "schublade", "kueche"],
  ["sideboard", "Sideboard", "schrank", "wohnen"],
  ["sideboardlinks", "Linke Tür", "fach", "sideboard"],
  ["buecherregal", "Bücherregal", "regal", "wohnen"],
  ["schreibtisch", "Schreibtisch", "sonstiges", "arbeiten"],
  ["schublade1", "Schublade 1", "schublade", "schreibtisch"],
  ["schublade2", "Schublade 2", "schublade", "schreibtisch", "Kabel und Netzteile"],
  ["aktenschrank", "Aktenschrank", "schrank", "arbeiten"],
  ["spiegelschrank", "Spiegelschrank", "schrank", "bad"],
  ["regal1", "Schwerlastregal", "regal", "keller", "Links neben der Treppe"],
  ["boden1", "Boden 1", "fach", "regal1"],
  ["boden2", "Boden 2", "fach", "regal1"],
  ["boden3", "Boden 3", "fach", "regal1"],
  ["weihnachten", "Kiste Weihnachten", "kiste", "boden3"],
  ["elektro", "Kiste Elektrokleinteile", "kiste", "boden2"],
  ["adapter", "Beutel Reiseadapter", "sonstiges", "elektro"],
  ["vorratsregal", "Vorratsregal", "regal", "keller"],
  ["werkzeugschrank", "Werkzeugschrank", "schrank", "garage"],
  ["werkzeugoben", "Schublade Handwerkzeug", "schublade", "werkzeugschrank"],
  ["werkzeugunten", "Schublade Schrauben, Dübel und alles, was sonst nirgends hinpasst", "schublade", "werkzeugschrank"],
  ["camping", "Kiste Camping", "kiste", "garage"],
];

const GRUPPEN: [id: string, name: string, mindestbestand: string | null][] = [
  ["milch", "Milch", "6"],
  ["nudeln", "Nudeln", "6"],
  ["tomaten", "Tomatenkonserven", "6"],
  ["batterien", "Batterien AA", "8"],
];
/** Bis 2.2 Beispielgruppen, aber Kategorien statt Austauschbarem; sie verschwinden, wenn nichts Eigenes darin liegt. */
const FRUEHERE_GRUPPEN = ["leuchtmittel", "werkzeug"];

const GESCHAEFTE: [id: string, name: string][] = [
  ["lidl", "Lidl"],
  ["rewe", "REWE"],
  ["aldi", "Aldi"],
  ["dm", "dm"],
];

interface Angaben {
  einheit?: string;
  gruppe?: string;
  mindest?: string;
  /** Geschäfte, bei denen es das gibt */
  bei?: string[];
  /** Id aus einem früheren Namen, damit Umbenanntes nicht doppelt dasteht */
  frueher?: string;
  beschreibung?: string;
  barcode?: string;
  vorwarn?: number;
  notiz?: string;
}
interface Stueck {
  /** Tage ab heute */
  ablauf?: number;
  kauf?: number;
  garantie?: number;
  preis?: number;
  serie?: string;
  zustand?: "NEU" | "GUT" | "ABGENUTZT" | "DEFEKT";
  ausgebucht?: true;
  verliehen?: { an: string; seit: number; bis?: number };
}
/** Exemplar: Ort (Raum, Lagerort, „@person“ oder leer), Menge, Angaben */
type Exemplar = [ort: string, menge: string, angaben?: Stueck];

const GEGENSTAENDE: [name: string, angaben: Angaben, ...exemplare: Exemplar[]][] = [
  // Küche und Vorrat
  ["Tomaten gehackt", { einheit: "dose", gruppe: "tomaten", barcode: "8005110170304", bei: ["lidl", "rewe", "aldi"] }, ["konserven", "2", { ablauf: 410 }], ["vorratsregal", "1", { ablauf: 520 }]],
  ["Tomaten passiert", { einheit: "dose", gruppe: "tomaten", bei: ["rewe"] }, ["konserven", "1", { ablauf: 300 }]],
  ["Kidneybohnen", { einheit: "dose", mindest: "2", bei: ["lidl"] }, ["konserven", "4", { ablauf: 640 }]],
  ["Kichererbsen", { einheit: "dose", mindest: "3", bei: ["lidl"] }, ["konserven", "1", { ablauf: 480 }]],
  ["Thunfisch in Olivenöl", { einheit: "dose" }, ["konserven", "3", { ablauf: 21 }], ["vorratsregal", "6", { ablauf: 380 }]],
  ["Mehl Type 405", { einheit: "kg", mindest: "2", bei: ["lidl", "aldi"] }, ["vorrat", "0.5", { ablauf: 95 }]],
  ["Zucker", { einheit: "kg", bei: ["lidl", "aldi"] }, ["vorrat", "1.5"]],
  ["Spaghetti", { einheit: "packung", gruppe: "nudeln", bei: ["lidl", "rewe"] }, ["vorrat", "3", { ablauf: 500 }]],
  ["Penne", { einheit: "packung", gruppe: "nudeln", bei: ["lidl", "rewe"] }, ["vorrat", "1", { ablauf: 430 }]],
  ["Reis Basmati", { einheit: "kg" }, ["vorrat", "2.25", { ablauf: 340 }]],
  ["Haferflocken", { einheit: "packung", bei: ["lidl", "rewe"] }, ["vorrat", "2", { ablauf: 6 }]],
  ["Olivenöl", { einheit: "flasche", mindest: "1", bei: ["rewe"] }, ["hochschrank", "1", { ablauf: 200 }], ["vorratsregal", "2", { ablauf: 400 }]],
  ["Milch A", { einheit: "l", gruppe: "milch", bei: ["lidl"], frueher: "milch-3-5" }, ["kuehlschrank", "2", { ablauf: 4 }]],
  ["Milch B", { einheit: "l", gruppe: "milch", bei: ["rewe"] }, ["kuehlschrank", "1", { ablauf: 6 }]],
  ["Joghurt natur", { einheit: "g", bei: ["lidl", "rewe"] }, ["kuehlschrank", "500", { ablauf: -2 }]],
  ["Parmesan", { einheit: "g" }, ["kuehlschrank", "180", { ablauf: 34 }]],
  ["Senf mittelscharf", { einheit: "stueck" }, ["kuehlschrank", "1", { ablauf: 120 }]],
  ["Paprikapulver edelsüß", { einheit: "dose" }, ["gewuerze", "1", { ablauf: -47 }]],
  ["Zimt gemahlen", { einheit: "dose" }, ["gewuerze", "1", { ablauf: 260 }]],
  ["Lorbeerblätter", { einheit: "packung" }, ["gewuerze", "1"]],
  ["Backpulver", { einheit: "packung", mindest: "3", bei: ["lidl", "rewe"] }, ["gewuerze", "7", { ablauf: 210 }]],
  ["Espressobohnen", { einheit: "g", mindest: "500", bei: ["rewe"] }, ["vorrat", "250", { ablauf: 60 }]],
  ["Mineralwasser", { einheit: "flasche", mindest: "6", bei: ["lidl", "aldi"] }, ["vorratsregal", "18"], ["kueche", "3"]],
  ["Apfelsaft naturtrüb", { einheit: "flasche", bei: ["lidl"] }, ["vorratsregal", "5", { ablauf: 150 }]],
  ["Rotwein Montepulciano d’Abruzzo", { einheit: "flasche" }, ["vorratsregal", "4"]],
  ["Teelichter", { einheit: "stueck", mindest: "20" }, ["sideboardlinks", "38"]],
  ["Gefrierbeutel 3 l", { einheit: "rolle" }, ["hochschrank", "1"]],
  ["Raclettegerät", { beschreibung: "Für acht Personen, mit Steinplatte" }, ["regal1", "1", { kauf: -1100, preis: 6999, zustand: "GUT" }]],
  ["Waffeleisen", {}, ["hochschrank", "1", { zustand: "GUT" }]],
  // Bad und Hausapotheke
  ["Ibuprofen 400 mg", { einheit: "packung", mindest: "1", vorwarn: 60 }, ["spiegelschrank", "1", { ablauf: 52 }]],
  ["Pflaster", { einheit: "packung", mindest: "2" }, ["spiegelschrank", "1"], ["camping", "1"]],
  ["Nasenspray", { einheit: "flasche" }, ["spiegelschrank", "1", { ablauf: -12 }]],
  ["Fieberthermometer", {}, ["spiegelschrank", "1", { serie: "FT-0098123", kauf: -700 }]],
  ["Zahnpasta", { einheit: "stueck", mindest: "2", bei: ["dm"] }, ["spiegelschrank", "3"]],
  ["Toilettenpapier", { einheit: "rolle", mindest: "8", bei: ["dm", "lidl"] }, ["bad", "4"], ["vorratsregal", "16"]],
  ["Sonnencreme LSF 50", { einheit: "flasche" }, ["spiegelschrank", "1", { ablauf: 180 }]],
  ["Duschgel", { einheit: "flasche", bei: ["dm"] }, ["bad", "2"]],
  // Wohnen und Arbeiten
  ["Brettspiel Siedler", {}, ["sideboardlinks", "1", { zustand: "GUT" }]],
  ["Spielkarten", { einheit: "set" }, ["sideboardlinks", "3"]],
  ["Digitalkamera Canon EOS 2000D", { beschreibung: "Mit Objektiv 18–55 mm und Tasche" }, ["sideboard", "1", { serie: "383072014455", kauf: -900, garantie: -170, preis: 38900, zustand: "GUT" }]],
  ["Fotoalbum Hochzeit", {}, ["buecherregal", "1"]],
  ["Kochbuch „Italien vegetarisch“", {}, ["buecherregal", "1"]],
  ["Reiseführer Norwegen", {}, ["buecherregal", "1", { verliehen: { an: "Familie Petersen", seit: -96, bis: -20 } }]],
  ["Beamer", { beschreibung: "Full HD, mit HDMI-Kabel" }, ["aktenschrank", "1", { serie: "EPS-X41-77120", kauf: -400, garantie: 330, preis: 54900, zustand: "GUT" }]],
  ["Laptop alt", { notiz: "Akku defekt, Daten sind gesichert." }, ["aktenschrank", "1", { serie: "PF0Y1K8A", zustand: "DEFEKT" }]],
  ["Druckerpapier A4", { einheit: "packung", mindest: "2" }, ["aktenschrank", "3"]],
  ["Druckerpatronen schwarz", { einheit: "stueck", mindest: "1" }, ["schublade1", "0"]],
  ["Briefumschläge", { einheit: "stueck" }, ["schublade1", "42"]],
  ["Klebeband", { einheit: "rolle" }, ["schublade1", "2"], ["werkzeugschrank", "1"]],
  ["Locher", {}, ["schublade1", "1"]],
  ["USB-C-Kabel", { einheit: "stueck" }, ["schublade2", "4"], ["wohnen", "1"], ["@anna", "1"]],
  ["HDMI-Kabel 2 m", { einheit: "stueck" }, ["schublade2", "2"]],
  ["Universalnetzteil 45 W", {}, ["schublade2", "1", { zustand: "GUT" }]],
  ["Externe Festplatte 2 TB", { beschreibung: "Sicherung der Fotos" }, ["schublade2", "1", { serie: "WX22A70K5512", kauf: -520, preis: 7490 }]],
  // Keller
  ["Batterien AA Varta", { einheit: "stueck", gruppe: "batterien" }, ["schublade2", "4", { ablauf: 1500 }], ["elektro", "8", { ablauf: 1900 }]],
  ["Akkus AA Eneloop", { einheit: "stueck", gruppe: "batterien" }, ["elektro", "8"]],
  ["Batterien AAA", { einheit: "stueck", mindest: "4", bei: ["aldi", "dm"] }, ["elektro", "2"]],
  ["Knopfzellen CR2032", { einheit: "stueck" }, ["elektro", "5", { ablauf: 700 }]],
  ["LED-Lampe E27 warmweiß", { einheit: "stueck", mindest: "2" }, ["elektro", "5"]],
  ["LED-Lampe GU10", { einheit: "stueck" }, ["elektro", "3"]],
  ["Reiseadapter Großbritannien", { einheit: "stueck" }, ["adapter", "2"]],
  ["Reiseadapter USA", { einheit: "stueck" }, ["adapter", "1"]],
  ["Verlängerungskabel 10 m", { einheit: "stueck" }, ["boden2", "2"], ["garage", "1", { zustand: "ABGENUTZT" }]],
  ["Christbaumkugeln rot", { einheit: "stueck" }, ["weihnachten", "24"]],
  ["Lichterkette außen", { einheit: "stueck", beschreibung: "20 m, mit Zeitschaltuhr" }, ["weihnachten", "2"]],
  ["Christbaumständer", {}, ["boden3", "1"]],
  ["Einmachgläser", { einheit: "stueck" }, ["boden1", "15"]],
  ["Wandfarbe weiß", { einheit: "l" }, ["boden1", "7.5", { ablauf: 25 }]],
  ["Koffer groß", {}, ["keller", "1"], ["keller", "1", { zustand: "ABGENUTZT" }]],
  ["Ersatzfilter für die Lüftungsanlage im Obergeschoss, Klasse F7, 200 × 200 mm, Doppelpack", { einheit: "packung", mindest: "1" }, ["boden1", "0"]],
  // Garage
  ["Akkuschrauber Bosch GSR 12V-15", { beschreibung: "Mit zwei Akkus und Ladegerät" }, ["werkzeugschrank", "1", { serie: "3601JF6001", kauf: -260, garantie: 470, preis: 12999, zustand: "NEU" }]],
  ["Bohrmaschine", {}, ["werkzeugschrank", "1", { zustand: "GUT", verliehen: { an: "Jonas Weber", seit: -9, bis: 12 } }]],
  ["Hammer", {}, ["werkzeugoben", "1"], ["keller", "1"]],
  ["Schraubendreher-Set", { einheit: "set" }, ["werkzeugoben", "1"]],
  ["Kreissäge", {}, ["garage", "1", { serie: "KS-190-4471", kauf: -1500, preis: 11900 }]],
  ["Spax-Schrauben 4 × 40", { einheit: "stueck" }, ["werkzeugunten", "180"]],
  ["Dübel 8 mm", { einheit: "stueck", mindest: "50" }, ["werkzeugunten", "35"]],
  ["Malervlies", { einheit: "m" }, ["garage", "12.5"]],
  ["Zelt für vier Personen", {}, ["camping", "1", { zustand: "GUT" }]],
  ["Gaskartuschen", { einheit: "stueck" }, ["camping", "3"]],
  ["Winterreifen 205/55 R16 mit Felgen, Profiltiefe zuletzt 6 mm, gewechselt im April", { einheit: "stueck" }, ["garage", "4"]],
  // Ohne Ort und verbraucht
  ["Ersatzschlüssel Gartentor", {}, ["", "2"]],
  ["Gästeluftmatratze", {}, ["", "1"]],
  ["Bügeleisen", {}, ["", "1"], ["", "1", { zustand: "DEFEKT", ausgebucht: true }]],
  ["Grillkohle", { einheit: "kg", mindest: "3" }, ["garage", "5", { ausgebucht: true }]],
];

/** Eingebuchter Einkauf bei Lidl vor fünf Tagen; der Bestand oben enthält ihn schon. */
const EINKAUF: [name: string, menge: string][] = [["Milch A", "2"], ["Kidneybohnen", "2"], ["Apfelsaft naturtrüb", "3"], ["Blumen", ""]];

const id = (art: string, name: string) => `bsp-${art}-${name}`;
/** Id aus dem Namen, nicht aus dem Platz in der Liste: Neue Einträge dürfen überall stehen. */
const nameAlsId = (name: string) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

const dingId = (name: string) => id("ding", GEGENSTAENDE.find(([n]) => n === name)?.[1].frueher ?? nameAlsId(name));

/** Id des Beispieleintrags oder eines eigenen gleichen Namens: „milch“ und „Milch“ sollen nicht nebeneinanderstehen. */
async function finde(tabelle: "artikelgruppe" | "geschaeft", tx: Tx, eigeneId: string, name: string): Promise<string> {
  const wo = { where: { OR: [{ id: eigeneId }, { name: { equals: name, mode: "insensitive" as const } }] }, select: { id: true } };
  const da = tabelle === "artikelgruppe" ? await tx.artikelgruppe.findMany(wo) : await tx.geschaeft.findMany(wo);
  return (da.find((e) => e.id !== eigeneId) ?? da[0])?.id ?? eigeneId;
}

async function schreibeEinkauf(tx: Tx, lidl: string, heute: Date): Promise<void> {
  const einkaufId = id("einkauf", "1");
  const vor5Tagen = new Date(heute.getTime() - 5 * 86_400_000);
  const daten = { geschaeftId: lidl, datum: vor5Tagen, stand: "GEBUCHT" as const, gebuchtAm: new Date(vor5Tagen.getTime() + 17 * 3_600_000), zurueckgenommenAm: null };
  await tx.einkauf.upsert({ where: { id: einkaufId }, create: { id: einkaufId, ...daten }, update: { ...daten, version: { increment: 1 } } });
  await tx.einkaufszeile.deleteMany({ where: { einkaufId } });
  for (const [reihenfolge, [name, menge]] of EINKAUF.entries()) {
    const e = menge ? await tx.exemplar.findUniqueOrThrow({ where: { id: `${dingId(name)}-1` } }) : null;
    await tx.einkaufszeile.create({
      data: {
        einkaufId, reihenfolge, text: name,
        // Mit dem jetzigen Stand des Exemplars, damit sich der Einkauf zurücknehmen lässt
        ...(e && {
          gegenstandId: e.gegenstandId, menge, lagerortId: e.lagerortId, raumId: e.raumId, ablaufAm: e.ablaufAm, exemplarId: e.id, mengeVorher: e.menge.sub(menge), ablaufVorher: e.ablaufAm, versionNachher: e.version,
        }),
      },
    });
  }
  // Einkaufsliste: ein freier Eintrag und ein von Hand gesetzter; sonst nur, was unter dem Mindestbestand liegt
  await tx.einkaufsposten.deleteMany({ where: { OR: [{ id: { startsWith: "bsp-" } }, { erledigtAm: null, OR: [{ gegenstandId: { startsWith: "bsp-" } }, { gruppeId: { startsWith: "bsp-" } }] }] } });
  await tx.einkaufsposten.createMany({
    data: [
      { id: id("posten", "geschenkpapier"), text: "Geschenkpapier", vonHand: true },
      { id: id("posten", "duschgel"), gegenstandId: dingId("Duschgel"), vonHand: true, menge: "2" },
    ],
  });
}

async function schreibeOrte(tx: Tx): Promise<Map<string, { raumId: string } | { lagerortId: string; imRaum: string }>> {
  const orte = new Map<string, { raumId: string } | { lagerortId: string; imRaum: string }>();
  for (const [i, [kurz, name, symbol, etage]] of RAEUME.entries()) {
    const daten = { name, symbol, etage: etage || null, reihenfolge: i + 1, standortId: "standort-zuhause" };
    await tx.raum.upsert({ where: { id: id("raum", kurz) }, create: { id: id("raum", kurz), ...daten }, update: { ...daten, version: { increment: 1 } } });
    orte.set(kurz, { raumId: id("raum", kurz) });
  }
  for (const [i, [kurz, name, art, liegtIn, beschreibung]] of LAGERORTE.entries()) {
    const eltern = orte.get(liegtIn);
    if (!eltern) throw new Error(`Beispieldaten: „${liegtIn}“ steht nicht vor „${kurz}“.`);
    const lagerortId = id("ort", kurz);
    const raumId = "raumId" in eltern ? eltern.raumId : eltern.imRaum;
    // Eine gelöschte Art darf das Einspielen nicht verhindern.
    const artId = (await tx.lagerortArt.findUnique({ where: { id: `art-${art}` } }))?.id ?? null;
    const daten = { name, artId, beschreibung: beschreibung ?? null, raumId, elternId: "raumId" in eltern ? null : eltern.lagerortId };
    const kennung = `BSP${"ABCDEFGHJK"[Math.floor(i / 10)]}${2 + (i % 8)}${"MN"[i % 10 >= 8 ? 1 : 0]}`;
    await tx.lagerort.upsert({ where: { id: lagerortId }, create: { id: lagerortId, kennung, ...daten }, update: { ...daten, version: { increment: 1 } } });
    orte.set(kurz, { lagerortId, imRaum: raumId });
  }
  return orte;
}

/** Legt den Beispiel-Haushalt an oder setzt ihn zurück. Vorher `darfBeispieldaten` fragen. */
export async function spieleBeispieldatenEin() {
  const heute = alsDatum(heuteInBerlin())!;
  const tag = (abstand: number | undefined) => (abstand === undefined ? null : new Date(heute.getTime() + abstand * 86_400_000));
  const { anna, ...zahlen } = await db.$transaction(
    async (tx) => {
      const anna = await tx.user.upsert({ where: { email: "anna@example.com" }, create: { email: "anna@example.com", name: "Anna", rolle: "EDITOR" }, update: {} });
      const orte = await schreibeOrte(tx);
      const gruppen = new Map<string, string>();
      for (const [kurz, name, mindestbestand] of GRUPPEN) {
        const gruppeId = await finde("artikelgruppe", tx, id("gruppe", kurz), name);
        gruppen.set(kurz, gruppeId);
        // Eine eigene Gruppe bleibt, wie sie ist.
        if (gruppeId === id("gruppe", kurz)) await tx.artikelgruppe.upsert({ where: { id: gruppeId }, create: { id: gruppeId, name, mindestbestand }, update: { name, mindestbestand } });
      }
      const geschaefte = new Map<string, string>();
      for (const [i, [kurz, name]] of GESCHAEFTE.entries()) {
        const geschaeftId = await finde("geschaeft", tx, id("geschaeft", kurz), name);
        geschaefte.set(kurz, geschaeftId);
        if (geschaeftId === id("geschaeft", kurz)) await tx.geschaeft.upsert({ where: { id: geschaeftId }, create: { id: geschaeftId, name, reihenfolge: i + 1 }, update: { name, reihenfolge: i + 1 } });
      }
      const jetzt = Date.now();
      let exemplare = 0;
      for (const [i, [name, a, ...stuecke]] of GEGENSTAENDE.entries()) {
        const gegenstandId = dingId(name);
        const daten = {
          name,
          einheitId: `einheit-${a.einheit ?? "stueck"}`,
          gruppeId: a.gruppe ? gruppen.get(a.gruppe)! : null,
          mindestbestand: a.mindest ?? null,
          beschreibung: a.beschreibung ?? null,
          barcode: a.barcode ?? null,
          ablaufVorwarnTage: a.vorwarn ?? null,
          notiz: a.notiz ?? null,
          // Über die letzten Monate verteilt, in gemischter Reihenfolge
          erstelltAm: new Date(jetzt - (((i * 37) % GEGENSTAENDE.length) + 1) * 86_400_000),
        };
        await tx.gegenstand.upsert({ where: { id: gegenstandId }, create: { id: gegenstandId, ...daten }, update: { ...daten, version: { increment: 1 } } });
        const geschaeftIds = (a.bei ?? []).map((g) => geschaefte.get(g)!);
        await tx.gegenstandGeschaeft.deleteMany({ where: { gegenstandId } });
        await tx.gegenstandGeschaeft.createMany({ data: geschaeftIds.map((geschaeftId) => ({ gegenstandId, geschaeftId })) });
        for (const [nr, [ort, menge, s = {}]] of stuecke.entries()) {
          exemplare++;
          const exemplarId = `${gegenstandId}-${nr + 1}`;
          const ziel = orte.get(ort);
          if (ort && !ort.startsWith("@") && !ziel) throw new Error(`Beispieldaten: Ort „${ort}“ gibt es nicht.`);
          const angaben = {
            menge,
            raumId: ziel && "raumId" in ziel ? ziel.raumId : null,
            lagerortId: ziel && "lagerortId" in ziel ? ziel.lagerortId : null,
            beiNutzerId: ort === "@anna" ? anna.id : null,
            ablaufAm: tag(s.ablauf),
            kaufdatum: tag(s.kauf),
            garantieBis: tag(s.garantie),
            kaufpreisCent: s.preis ?? null,
            seriennummer: s.serie ?? null,
            zustand: s.zustand ?? null,
            ausgebuchtAm: s.ausgebucht ? new Date(jetzt - 5 * 86_400_000) : null,
          };
          await tx.exemplar.upsert({ where: { id: exemplarId }, create: { id: exemplarId, gegenstandId, ...angaben }, update: { ...angaben, gegenstandId, version: { increment: 1 } } });
          if (!s.verliehen) continue;
          const verleih = { an: s.verliehen.an, verliehenAm: tag(s.verliehen.seit)!, rueckgabeGeplant: tag(s.verliehen.bis), zurueckAm: null };
          // Ein später von Hand angelegter offener Verleih ginge sonst gegen „höchstens ein offener“.
          await tx.verleih.deleteMany({ where: { exemplarId, zurueckAm: null, id: { not: `${exemplarId}-verleih` } } });
          await tx.verleih.upsert({ where: { id: `${exemplarId}-verleih` }, create: { id: `${exemplarId}-verleih`, exemplarId, ...verleih }, update: verleih });
        }
      }
      await tx.artikelgruppe.deleteMany({ where: { id: { in: FRUEHERE_GRUPPEN.map((g) => id("gruppe", g)) }, gegenstaende: { none: {} } } });
      await schreibeEinkauf(tx, geschaefte.get("lidl")!, heute);
      return { anna, raeume: RAEUME.length, lagerorte: LAGERORTE.length, gegenstaende: GEGENSTAENDE.length, exemplare };
    },
    { timeout: 60_000 },
  );
  return { ...zahlen, anhaenge: await haengeBeispielbilderAn({ nutzer: { ...anna, rolle: "EDITOR" } }) };
}
