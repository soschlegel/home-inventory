// Orte lesen: der Pfad entsteht per rekursiver Abfrage und wird nirgends gespeichert.

import { Prisma } from "@/generated/prisma/client";
import { KEIN_ORT, ortSchluessel, personOrt, type OrtAnzeige, type OrtEintrag, type OrtZiel } from "@/lib/ort";
import { RegelFehler } from "@/server/access/fehler";
import type { db, Tx } from "@/server/db";

type Leser = Tx | typeof db;

/**
 * Hilfstabelle `ort` (hinter `WITH RECURSIVE`): je Raum und Lagerort Schlüssel, Namen vom Raum an und die Schlüssel aller Orte
 * darüber einschließlich seiner selbst.
 */
export const ORT_TABELLE = Prisma.sql`
  ort AS (
    SELECT 'raum:' || r."id" AS schluessel, r."id" AS "raumId", NULL::text AS "lagerortId",
           CASE WHEN (SELECT count(*) FROM "Standort") > 1 THEN ARRAY[s."name", r."name"] ELSE ARRAY[r."name"] END AS pfad,
           ARRAY['raum:' || r."id"] AS kette
    FROM "Raum" r JOIN "Standort" s ON s."id" = r."standortId"
    UNION ALL
    SELECT 'lagerort:' || l."id", l."raumId", l."id", o.pfad || l."name", o.kette || ('lagerort:' || l."id")
    FROM "Lagerort" l
    JOIN ort o ON o.schluessel = COALESCE('lagerort:' || l."elternId", 'raum:' || l."raumId")
  )`;

/** Ordnet Namen wie im Wörterbuch und Zahlen nach ihrem Wert: „Kiste 2“ vor „Kiste 10“. */
export const namensOrdnung = new Intl.Collator("de", { numeric: true });

/** Alle Räume und Lagerorte in Baumreihenfolge mit Pfad und Anzahl der Gegenstände. */
export async function leseOrte(tx: Leser): Promise<OrtEintrag[]> {
  const [raeume, lagerorte, pfade, inhalt] = await Promise.all([
    tx.raum.findMany({ include: { standort: true } }),
    tx.lagerort.findMany({ include: { art: true } }),
    tx.$queryRaw<{ schluessel: string; pfad: string[]; kette: string[] }[]>`WITH RECURSIVE ${ORT_TABELLE} SELECT schluessel, pfad, kette FROM ort`,
    tx.exemplar.findMany({
      where: { ausgebuchtAm: null, OR: [{ raumId: { not: null } }, { lagerortId: { not: null } }] },
      distinct: ["gegenstandId", "raumId", "lagerortId"],
      select: { gegenstandId: true, raumId: true, lagerortId: true },
    }),
  ]);
  const lage = new Map(pfade.map((p) => [p.schluessel, p]));
  const direkt = new Map<string, Set<string>>();
  const gesamt = new Map<string, Set<string>>();
  const merke = (ziel: Map<string, Set<string>>, schluessel: string, id: string) => {
    const menge = ziel.get(schluessel);
    if (menge) menge.add(id);
    else ziel.set(schluessel, new Set([id]));
  };
  for (const e of inhalt) {
    const schluessel = exemplarOrt(e);
    merke(direkt, schluessel, e.gegenstandId);
    for (const s of lage.get(schluessel)?.kette ?? []) merke(gesamt, s, e.gegenstandId);
  }

  const unter = Map.groupBy(lagerorte, (l) => (l.elternId ? ortSchluessel("lagerort", l.elternId) : ortSchluessel("raum", l.raumId)));
  const orte: OrtEintrag[] = [];
  const zahlen = (schluessel: string) => ({ direkt: direkt.get(schluessel)?.size ?? 0, gesamt: gesamt.get(schluessel)?.size ?? 0 });
  const haengeAn = (eltern: string, tiefe: number, standortId: string) => {
    for (const l of (unter.get(eltern) ?? []).sort((a, b) => namensOrdnung.compare(a.name, b.name))) {
      const schluessel = ortSchluessel("lagerort", l.id);
      orte.push({
        schluessel, art: "lagerort", id: l.id, name: l.name, pfad: lage.get(schluessel)?.pfad ?? [l.name], tiefe, eltern, standortId,
        symbol: l.art?.symbol ?? null, farbe: l.art?.farbe ?? null, artName: l.art?.name ?? null, ...zahlen(schluessel),
      });
      haengeAn(schluessel, tiefe + 1, standortId);
    }
  };
  raeume.sort(
    (a, b) =>
      a.standort.reihenfolge - b.standort.reihenfolge ||
      namensOrdnung.compare(a.standort.name, b.standort.name) ||
      a.reihenfolge - b.reihenfolge ||
      namensOrdnung.compare(a.name, b.name),
  );
  for (const r of raeume) {
    const schluessel = ortSchluessel("raum", r.id);
    orte.push({
      schluessel, art: "raum", id: r.id, name: r.name, pfad: lage.get(schluessel)?.pfad ?? [r.name], tiefe: 0, eltern: null, standortId: r.standortId,
      symbol: r.symbol ?? "door-open", farbe: null, artName: null, ...zahlen(schluessel),
    });
    haengeAn(schluessel, 1, r.standortId);
  }
  return orte;
}

/** Ortsschlüssel eines Exemplars; „“ ohne Ort. */
export function exemplarOrt(e: { lagerortId: string | null; raumId: string | null; beiNutzerId?: string | null }): string {
  if (e.lagerortId) return ortSchluessel("lagerort", e.lagerortId);
  if (e.raumId) return ortSchluessel("raum", e.raumId);
  return e.beiNutzerId ? ortSchluessel("person", e.beiNutzerId) : "";
}

export const personName = (nutzer: { name: string | null; email: string }) => nutzer.name ?? nutzer.email;

/** Pfad und Aussehen der genannten Orte (Exemplare mit ihrem Ort). */
export async function leseOrtAnzeigen(tx: Leser, exemplare: Parameters<typeof exemplarOrt>[0][]): Promise<(schluessel: string) => OrtAnzeige> {
  const schluessel = [...new Set(exemplare.map(exemplarOrt))].filter(Boolean);
  const anzeigen = new Map<string, OrtAnzeige>();
  if (schluessel.length > 0) {
    const orte = await tx.$queryRaw<OrtAnzeige[]>`
      WITH RECURSIVE ${ORT_TABELLE}
      SELECT o.schluessel, o.pfad, CASE WHEN l."id" IS NULL THEN COALESCE(r."symbol", 'door-open') ELSE a."symbol" END AS symbol, a."farbe" AS farbe
      FROM ort o
      JOIN "Raum" r ON r."id" = o."raumId"
      LEFT JOIN "Lagerort" l ON l."id" = o."lagerortId"
      LEFT JOIN "LagerortArt" a ON a."id" = l."artId"
      WHERE o.schluessel = ANY(${schluessel})`;
    for (const o of orte) anzeigen.set(o.schluessel, o);
    const personen = exemplare.map((e) => e.beiNutzerId).filter((id) => typeof id === "string");
    if (personen.length > 0) {
      for (const n of await tx.user.findMany({ where: { id: { in: personen } }, select: { id: true, name: true, email: true } })) {
        anzeigen.set(ortSchluessel("person", n.id), personOrt({ id: n.id, name: personName(n) }));
      }
    }
  }
  return (s) => anzeigen.get(s) ?? KEIN_ORT;
}

/** Spalten eines Exemplars für einen Ort. Prüft, dass es ihn gibt; vorher `sperreOrte` aufrufen, damit er bleibt. */
export async function ortSpalten(tx: Tx, ziel: OrtZiel | null): Promise<{ lagerortId: string | null; raumId: string | null; beiNutzerId: string | null }> {
  const spalten = { lagerortId: null, raumId: null, beiNutzerId: null };
  if (!ziel) return spalten;
  const where = { where: { id: ziel.id }, select: { id: true } };
  if (ziel.art === "person") {
    if (!(await tx.user.findUnique(where))) throw new RegelFehler("Diese Person gibt es nicht mehr. Bitte einen anderen Ort wählen.");
    return { ...spalten, beiNutzerId: ziel.id };
  }
  const gefunden = ziel.art === "raum" ? await tx.raum.findUnique(where) : await tx.lagerort.findUnique(where);
  if (!gefunden) throw new RegelFehler("Diesen Ort gibt es nicht mehr. Bitte einen anderen wählen.");
  return ziel.art === "raum" ? { ...spalten, raumId: ziel.id } : { ...spalten, lagerortId: ziel.id };
}
