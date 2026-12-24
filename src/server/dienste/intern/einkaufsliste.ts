// Einkaufsliste zusammenstellen: Fehlmengen werden aus dem Mindestbestand berechnet, gespeichert sind nur Haken und von Hand
// gesetzte Posten.

import type { Einkaufsposten } from "@/generated/prisma/client";
import { postenSchluessel, type Einkaufsliste, type ListenEintrag, type Sorte } from "@/lib/einkauf";
import { addiere, subtrahiere, vergleiche } from "@/lib/menge";
import type { db, Tx } from "@/server/db";
import { leseFehlbestaende } from "./bestand";
import { namensOrdnung } from "./orte";

type Leser = Tx | typeof db;

export const postenVon = (p: Pick<Einkaufsposten, "id" | "gruppeId" | "gegenstandId">) =>
  p.gruppeId ? postenSchluessel("gruppe", p.gruppeId) : p.gegenstandId ? postenSchluessel("gegenstand", p.gegenstandId) : postenSchluessel("frei", p.id);

const groesste = (...mengen: (string | null | undefined)[]) =>
  mengen.reduce<string | null>((max, m) => (m && (max === null || vergleiche(m, max) > 0) ? m : max), null);

/** Nach letztem gebuchten Kauf, der jüngste zuerst; dann nach Namen. */
async function leseLetzteKaeufe(tx: Leser, ids: string[]): Promise<Map<string, number>> {
  const zeilen = await tx.$queryRaw<{ id: string; zuletzt: Date }[]>`
    SELECT z."gegenstandId" AS id, max(GREATEST(e."datum"::timestamp, LEAST(e."gebuchtAm", e."datum"::timestamp + interval '1 day'))) AS zuletzt
    FROM "Einkaufszeile" z JOIN "Einkauf" e ON e."id" = z."einkaufId"
    WHERE e."stand" = 'GEBUCHT' AND z."gegenstandId" = ANY(${ids}) GROUP BY z."gegenstandId"`;
  return new Map(zeilen.map((z) => [z.id, z.zuletzt.getTime()]));
}

export const GESCHAEFTE_ORDNUNG = [{ reihenfolge: "asc" as const }, { name: "asc" as const }];

/**
 * Die ganze Liste. Fehlt ein Gegenstand selbst und in seiner Gruppe, zählt er einmal: Was von ihm auf der Liste steht, geht vom
 * Bedarf der Gruppe ab. `posten` sind die offenen Zeilen dazu, je Schlüssel.
 */
export async function leseEinkaufsliste(tx: Leser): Promise<{ eintraege: ListenEintrag[]; posten: Map<string, Einkaufsposten> }> {
  const [fehlbestaende, offene] = await Promise.all([leseFehlbestaende(tx), tx.einkaufsposten.findMany({ where: { erledigtAm: null }, orderBy: { erstelltAm: "asc" } })]);
  const posten = new Map(offene.map((p) => [postenVon(p), p]));
  const fehlt = new Map(fehlbestaende.map((f) => [postenSchluessel(f.art, f.id), f]));
  // Ein Haken ohne Bedarf und ohne Eintrag von Hand zählt nicht mehr.
  const schluessel = new Set([...fehlt.keys(), ...offene.filter((p) => p.vonHand).map(postenVon)]);
  const idsVon = (art: string) => [...schluessel].filter((s) => s.startsWith(`${art}:`)).map((s) => s.slice(art.length + 1));

  const [gegenstaende, gruppen] = await Promise.all([
    tx.gegenstand.findMany({
      where: { OR: [{ id: { in: idsVon("gegenstand") } }, { gruppeId: { in: idsVon("gruppe") } }] },
      select: { id: true, name: true, gruppeId: true, einheit: { select: { name: true, mehrzahl: true } }, geschaefte: { select: { geschaeftId: true } } },
    }),
    tx.artikelgruppe.findMany({ where: { id: { in: idsVon("gruppe") } }, select: { id: true, name: true } }),
  ]);
  const zuletzt = await leseLetzteKaeufe(tx, gegenstaende.map((g) => g.id));
  gegenstaende.sort((a, b) => (zuletzt.get(b.id) ?? 0) - (zuletzt.get(a.id) ?? 0) || namensOrdnung.compare(a.name, b.name));
  const alsSorte = (g: (typeof gegenstaende)[number]): Sorte => ({ id: g.id, name: g.name, einheit: g.einheit, geschaefte: g.geschaefte.map((x) => x.geschaeftId) });

  const basis = (art: ListenEintrag["art"], id: string) => {
    const s = postenSchluessel(art, id);
    const p = posten.get(s);
    const f = fehlt.get(s);
    return {
      p,
      fehlt: f?.fehlt ?? null,
      felder: {
        schluessel: s,
        art,
        id,
        bedarf: f ? { bestand: f.bestand, mindestbestand: f.mindestbestand } : null,
        vonHand: p?.vonHand ?? false,
        geschaeftId: p?.geschaeftId ?? null,
        haken: p?.abgehakt ? { sorteId: p.sorteId, menge: p.hakenMenge?.toFixed() ?? null, geschaeftId: p.hakenGeschaeftId } : null,
      },
    };
  };

  const eintraege: ListenEintrag[] = [];
  /** je Gruppe: was von ihren Gegenständen einzeln auf der Liste steht */
  const einzeln = new Map<string, string>();
  for (const g of gegenstaende.filter((x) => schluessel.has(postenSchluessel("gegenstand", x.id)))) {
    const { p, fehlt: menge, felder } = basis("gegenstand", g.id);
    const soll = groesste(p?.menge?.toFixed(), menge) ?? "1";
    eintraege.push({ ...felder, name: g.name, einheit: g.einheit, soll, sorten: [alsSorte(g)] });
    if (g.gruppeId) einzeln.set(g.gruppeId, addiere(einzeln.get(g.gruppeId) ?? "0", felder.haken?.menge ?? soll));
  }
  for (const gruppe of gruppen) {
    const { p, fehlt: menge, felder } = basis("gruppe", gruppe.id);
    const rest = menge && subtrahiere(menge, einzeln.get(gruppe.id) ?? "0");
    const offen = rest && vergleiche(rest, "0") > 0 ? rest : null;
    // Schon Abgehaktes bleibt stehen, auch wenn eine einzelne Sorte den Bedarf inzwischen mit deckt.
    if (!offen && !felder.vonHand && !felder.haken) continue;
    const sorten = gegenstaende.filter((g) => g.gruppeId === gruppe.id).map(alsSorte);
    eintraege.push({ ...felder, name: gruppe.name, einheit: sorten[0]?.einheit ?? null, soll: groesste(p?.menge?.toFixed(), offen) ?? felder.haken?.menge ?? "1", sorten });
  }
  for (const p of offene.filter((x) => x.text !== null)) {
    eintraege.push({ ...basis("frei", p.id).felder, name: p.text!, einheit: null, soll: p.menge?.toFixed() ?? null, sorten: [] });
  }
  return { eintraege: eintraege.sort((a, b) => namensOrdnung.compare(a.name, b.name)), posten };
}

/** Liste samt Geschäften und angefangenen Einkäufen, wie der Browser sie bekommt. */
export async function leseGanzeListe(tx: Leser): Promise<Einkaufsliste> {
  const jetzt = new Date().toISOString();
  const [{ eintraege }, geschaefte, entwuerfe] = await Promise.all([
    leseEinkaufsliste(tx),
    tx.geschaeft.findMany({ orderBy: GESCHAEFTE_ORDNUNG, select: { id: true, name: true } }),
    tx.einkauf.findMany({
      where: { stand: "ENTWURF" },
      orderBy: { erstelltAm: "asc" },
      select: { id: true, geschaeft: { select: { id: true, name: true } }, _count: { select: { zeilen: true } } },
    }),
  ]);
  return { jetzt, eintraege, geschaefte, entwuerfe: entwuerfe.map(({ _count, ...e }) => ({ ...e, waren: _count.zeilen })) };
}

/**
 * Nimmt Haken weg, deren Fehlmenge gedeckt ist; sonst stünde der Posten beim nächsten Bedarf schon als erledigt da. Am Ende jeder
 * Transaktion aufrufen, die Bestand erhöht oder einen Mindestbestand ändert.
 */
export async function raeumeHaken(tx: Tx): Promise<void> {
  const gehakt = await tx.einkaufsposten.findMany({ where: { erledigtAm: null, abgehakt: true, vonHand: false }, orderBy: { id: "asc" } });
  if (gehakt.length === 0) return;
  const fehlt = new Set((await leseFehlbestaende(tx)).map((f) => postenSchluessel(f.art, f.id)));
  const ids = gehakt.filter((p) => !fehlt.has(postenVon(p))).map((p) => p.id);
  if (ids.length === 0) return;
  await tx.$queryRaw`SELECT 1 FROM "Einkaufsposten" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR UPDATE`;
  await tx.einkaufsposten.updateMany({ where: { id: { in: ids }, vonHand: false }, data: HAKEN_WEG() });
}

export const HAKEN_WEG = () => ({
  abgehakt: false, sorteId: null, hakenMenge: null, hakenGeschaeftId: null, hakenStand: new Date(), hakenKennung: null, version: { increment: 1 },
});
