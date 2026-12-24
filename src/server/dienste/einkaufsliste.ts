// Einkaufsliste: ansehen, abhaken, von Hand ergänzen. Abhaken ändert den Bestand nicht; das tut erst das Einbuchen (einkaeufe.ts).

import { z } from "zod";
import type { Einkaufsposten } from "@/generated/prisma/client";
import { lesePosten, ordneEin, postenSchluessel, type Einkaufsliste, type SendeErgebnis } from "@/lib/einkauf";
import type { EinheitName } from "@/lib/menge";
import { passt, suchWoerter } from "@/lib/suchtext";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, ZugriffsFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { listeGegenstaende } from "./gegenstaende";
import { pruefe } from "./gemeinsam";
import { leseFehlbestaende } from "./intern/bestand";
import { HAKEN_WEG, leseGanzeListe } from "./intern/einkaufsliste";
import * as feld from "./intern/felder";
import { namensOrdnung } from "./intern/orte";
import { sperreZeile, transaktion } from "./intern/transaktion";

/** Die ganze Liste in einem Abruf; die Sicht je Geschäft bildet der Browser (src/lib/einkauf.ts). */
export async function ladeEinkaufsliste(akteur: Akteur): Promise<Einkaufsliste> {
  verlangeLesen(akteur);
  return leseGanzeListe(db);
}

// ---------------------------------------------------------------------------
// Änderungen aus dem Browser, auch verspätet und mehrfach
// ---------------------------------------------------------------------------

const BASIS = {
  kennung: z.string().regex(/^[A-Za-z0-9-]{4,60}\.\d{1,16}$/),
  stempel: z.number().int().min(0).max(8_640_000_000_000_000),
};
const AENDERUNG = z.discriminatedUnion("art", [
  z.object({
    ...BASIS,
    art: z.literal("haken"),
    schluessel: z.string().max(150),
    haken: z.object({ sorteId: feld.wahlweiseId, menge: feld.kaufMenge, geschaeftId: feld.wahlweiseId }).nullable(),
  }),
  z.object({ ...BASIS, art: z.literal("frei"), id: z.string().regex(/^[A-Za-z0-9-]{8,60}$/), text: feld.name(200, "Bitte etwas eingeben."), geschaeftId: feld.wahlweiseId }),
]);
type Geprueft = z.output<typeof AENDERUNG>;
const EINGEBUCHT = "schon eingebucht";
const GEAENDERT = "inzwischen von jemand anderem geändert";
const WEG = "steht nicht mehr auf der Liste";

/**
 * Übernimmt Haken und freie Einträge in der gesendeten Reihenfolge und liefert die neue Liste. Jede Änderung trägt ihre Zeit:
 * Eine verspätete ersetzt nichts Neueres und öffnet nichts Eingebuchtes wieder; dieselbe zweimal zu senden, ändert nichts.
 */
export async function wendeAenderungenAn(akteur: Akteur, aenderungen: unknown): Promise<SendeErgebnis> {
  verlangeSchreiben(akteur);
  const { liste } = pruefe(z.object({ liste: z.array(z.looseObject({ kennung: z.string().max(100) })).min(1).max(500) }), { liste: aenderungen });
  const verworfen: SendeErgebnis["verworfen"] = [];
  for (const roh of liste) {
    const verwirf = (name: string, grund: string) => verworfen.push({ kennung: roh.kennung, name, grund });
    const gelesen = AENDERUNG.safeParse(roh);
    if (!gelesen.success) {
      verwirf("Eine Änderung", "war unlesbar");
      continue;
    }
    const a = { ...gelesen.data, stempel: Math.min(gelesen.data.stempel, Date.now()) };
    try {
      const problem = await transaktion((tx) => (a.art === "frei" ? legeFreienAn(tx, akteur, a) : setzeHaken(tx, akteur, a)));
      if (problem) verwirf(problem.name, problem.grund);
    } catch (fehler) {
      if (!(fehler instanceof ZugriffsFehler)) throw fehler;
      verwirf(a.art === "frei" ? `„${a.text}“` : "Ein Haken", fehler.message);
    }
  }
  return { liste: await leseGanzeListe(db), verworfen };
}

type Problem = { name: string; grund: string } | null;

async function legeFreienAn(tx: Tx, akteur: Akteur, a: Extract<Geprueft, { art: "frei" }>): Promise<Problem> {
  // Die Kennung kommt vom Browser; steht sie schon da (auch erledigt), war es eine Doppelsendung.
  const { count } = await tx.einkaufsposten.createMany({ data: [{ id: a.id, text: a.text, vonHand: true, geschaeftId: a.geschaeftId }], skipDuplicates: true });
  if (count > 0) await auditEintrag(tx, akteur, "anlegen", "Einkaufsposten", a.id, { text: a.text });
  return null;
}

/** Offene Zeile zu einem Schlüssel, gesperrt. */
async function offenerPosten(tx: Tx, art: string, id: string): Promise<Einkaufsposten | null> {
  const wo = art === "gruppe" ? { gruppeId: id } : art === "gegenstand" ? { gegenstandId: id } : { id };
  const gefunden = await tx.einkaufsposten.findFirst({ where: { ...wo, erledigtAm: null } });
  if (!gefunden) return null;
  await sperreZeile(tx, "Einkaufsposten", gefunden.id);
  // Neu lesen: Wer die Sperre vorher hatte, kann ihn eingebucht haben.
  return tx.einkaufsposten.findFirst({ where: { id: gefunden.id, erledigtAm: null } });
}

async function setzeHaken(tx: Tx, akteur: Akteur, a: Extract<Geprueft, { art: "haken" }>): Promise<Problem> {
  const ziel = lesePosten(a.schluessel);
  if (!ziel) return { name: "Ein Haken", grund: WEG };
  const { art, id } = ziel;
  // Reihenfolge wie beim Einbuchen: Gruppe, Gegenstand, dann der Posten.
  if (art === "gruppe") await sperreZeile(tx, "Artikelgruppe", id);
  const ware = art === "gegenstand" ? id : a.haken?.sorteId;
  if (ware) await sperreZeile(tx, "Gegenstand", ware);
  const name =
    (art === "gruppe"
      ? (await tx.artikelgruppe.findUnique({ where: { id } }))?.name
      : art === "gegenstand"
        ? (await tx.gegenstand.findUnique({ where: { id } }))?.name
        : (await tx.einkaufsposten.findUnique({ where: { id } }))?.text) ?? null;
  if (name === null) return { name: "Ein Haken", grund: WEG };
  const verwirf = (grund: string): Problem => ({ name: `„${name}“`, grund });

  // Schon eingebucht oder von der Liste genommen, nachdem diese Änderung im Browser entstand?
  const wo = art === "gruppe" ? { gruppeId: id } : art === "gegenstand" ? { gegenstandId: id } : { id };
  const erledigt = await tx.einkaufsposten.findFirst({ where: { ...wo, erledigtAm: { not: null } }, orderBy: { erledigtAm: "desc" } });
  if (erledigt) {
    if (erledigt.hakenKennung === a.kennung) return null;
    if (art === "frei" || a.stempel <= erledigt.erledigtAm!.getTime()) return verwirf(erledigt.einkaufId ? EINGEBUCHT : WEG);
  }

  let posten = await offenerPosten(tx, art, id);
  if (!posten?.vonHand && !(await leseFehlbestaende(tx)).some((f) => f.art === art && f.id === id)) return a.haken ? verwirf(WEG) : null;
  if (!posten) {
    if (!a.haken) return null;
    // Zwei gleichzeitige erste Haken: Der Teilindex lässt nur eine Zeile zu, der zweite nimmt die vorhandene.
    await tx.einkaufsposten.createMany({ data: [wo], skipDuplicates: true });
    posten = await offenerPosten(tx, art, id);
    if (!posten) return verwirf(EINGEBUCHT);
  }
  const lage = ordneEin(a, { kennung: posten.hakenKennung, stand: posten.hakenStand });
  if (lage === "doppelt") return null;
  if (lage === "veraltet") return posten.abgehakt === (a.haken !== null) ? null : verwirf(GEAENDERT);

  let sorteId = a.haken?.sorteId ?? null;
  if (a.haken && art === "gegenstand") sorteId = id;
  if (art === "frei") sorteId = null;
  if (sorteId && art === "gruppe" && !(await tx.gegenstand.findFirst({ where: { id: sorteId, gruppeId: id } }))) return verwirf("die gewählte Sorte gehört nicht mehr dazu");
  const hakenStand = new Date(Math.max(a.stempel, posten.hakenStand?.getTime() ?? 0));
  await tx.einkaufsposten.update({
    where: { id: posten.id },
    data: {
      abgehakt: a.haken !== null, sorteId, hakenMenge: a.haken?.menge ?? null, hakenGeschaeftId: a.haken?.geschaeftId ?? null,
      hakenStand, hakenKennung: a.kennung, version: { increment: 1 },
    },
  });
  await auditEintrag(tx, akteur, a.haken ? "abhaken" : "haken-aufheben", "Einkaufsposten", posten.id, { posten: a.schluessel, menge: a.haken?.menge ?? null });
  return null;
}

// ---------------------------------------------------------------------------
// Von Hand gesetzte Posten
// ---------------------------------------------------------------------------

const POSTEN = z.object({ menge: feld.kaufMenge, geschaeftId: feld.wahlweiseId, text: feld.name(200).optional() });

/**
 * Setzt eine Gruppe oder einen Gegenstand auf die Liste, auch ohne Mindestbestand, oder ändert Menge, Geschäft und (bei freien
 * Einträgen) Text. Freie Einträge legt `wendeAenderungenAn` an.
 */
export async function setzeAufListe(akteur: Akteur, schluessel: string, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const { text, ...daten } = pruefe(POSTEN, eingabe);
  const ziel = lesePosten(schluessel);
  if (!ziel) throw new EingabeFehler({ schluessel: "Bitte etwas auswählen." });
  const { art, id } = ziel;
  await transaktion(async (tx) => {
    if (art !== "frei") {
      // Hält das Löschen auf und meldet Gelöschtes verständlich.
      if (!(await sperreZeile(tx, art === "gruppe" ? "Artikelgruppe" : "Gegenstand", id))) throw new NichtGefundenFehler("Das gibt es nicht mehr.");
      await tx.einkaufsposten.createMany({ data: [art === "gruppe" ? { gruppeId: id } : { gegenstandId: id }], skipDuplicates: true });
    }
    const posten = await offenerPosten(tx, art, id);
    if (!posten) throw new NichtGefundenFehler("Dieser Eintrag steht nicht mehr auf der Liste.");
    await tx.einkaufsposten.update({ where: { id: posten.id }, data: { ...daten, ...(art === "frei" && text && { text }), vonHand: true, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, posten.vonHand ? "aendern" : "anlegen", "Einkaufsposten", posten.id, { posten: schluessel, menge: daten.menge ?? null });
  });
}

/** Nimmt einen von Hand gesetzten Posten weg. Was unter dem Mindestbestand liegt, bleibt als berechneter Bedarf stehen. */
export async function nimmVonListe(akteur: Akteur, schluessel: string): Promise<void> {
  verlangeSchreiben(akteur);
  const ziel = lesePosten(schluessel);
  if (!ziel) throw new EingabeFehler({ schluessel: "Bitte etwas auswählen." });
  await transaktion(async (tx) => {
    const posten = await offenerPosten(tx, ziel.art, ziel.id);
    if (!posten) throw new NichtGefundenFehler("Dieser Eintrag steht nicht mehr auf der Liste.");
    if (!posten.vonHand) throw new RegelFehler("Der Eintrag folgt aus dem Mindestbestand und verschwindet, sobald genug da ist.");
    // Freie Einträge bleiben als erledigt gespeichert: So legt eine Doppelsendung sie nicht neu an.
    await tx.einkaufsposten.update({
      where: { id: posten.id },
      data: ziel.art === "frei" ? { erledigtAm: new Date(), version: { increment: 1 } } : { ...HAKEN_WEG(), vonHand: false, menge: null, geschaeftId: null },
    });
    await auditEintrag(tx, akteur, "entfernen", "Einkaufsposten", posten.id, { posten: schluessel });
  });
}

export interface ListenTreffer {
  schluessel: string;
  name: string;
  /** Bestand mit Einheit, nur bei Gegenständen */
  bestand: string | null;
  einheit: EinheitName | null;
}

const GRUPPEN_TREFFER = 3;
const GEGENSTAND_TREFFER = 6;

/** Gruppen und Gegenstände beim Tippen, zum Ergänzen der Liste und eines Einkaufs. */
export async function sucheFuerListe(akteur: Akteur, eingabe: string): Promise<{ gruppen: ListenTreffer[]; gegenstaende: ListenTreffer[] }> {
  verlangeLesen(akteur);
  const woerter = suchWoerter(String(eingabe ?? ""));
  if (woerter.length === 0) return { gruppen: [], gegenstaende: [] };
  const [gruppen, treffer] = await Promise.all([db.artikelgruppe.findMany({ select: { id: true, name: true } }), listeGegenstaende(akteur, { suche: eingabe, jeSeite: GEGENSTAND_TREFFER })]);
  return {
    gruppen: gruppen
      .filter((g) => passt(g.name, woerter))
      .sort((a, b) => a.name.length - b.name.length || namensOrdnung.compare(a.name, b.name))
      .slice(0, GRUPPEN_TREFFER)
      .map((g) => ({ schluessel: postenSchluessel("gruppe", g.id), name: g.name, bestand: null, einheit: null })),
    gegenstaende: treffer.eintraege.map((g) => ({ schluessel: postenSchluessel("gegenstand", g.id), name: g.name, bestand: g.bestand, einheit: g.einheit })),
  };
}
