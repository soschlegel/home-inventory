// Bestand lesen: Mindestbestand (Gegenstand und Gruppe), Ablauf und die Kurzfassung eines Gegenstands für Listen und Treffer.

import { Prisma } from "@/generated/prisma/client";
import { ablaufStand, alsTag, VORWARN_TAGE, type AblaufStand } from "@/lib/datum";
import { addiere, subtrahiere, vergleiche, type EinheitName } from "@/lib/menge";
import type { OrtAnzeige } from "@/lib/ort";
import type { db, Tx } from "@/server/db";
import { HAUPTFOTO } from "./anhang";
import { exemplarOrt, leseOrtAnzeigen, namensOrdnung } from "./orte";

type Leser = Tx | typeof db;

export interface Fehlbestand {
  art: "gegenstand" | "gruppe";
  id: string;
  name: string;
  bestand: string;
  mindestbestand: string;
  /** Mindestbestand minus Bestand */
  fehlt: string;
  /** null nur bei einer Gruppe ohne Gegenstände */
  einheit: EinheitName | null;
  /** Gegenstände, die den Fehlbestand ausmachen: der eine oder alle der Gruppe */
  gegenstaende: { id: string; name: string; bestand: string }[];
}

/**
 * Alles unter seinem Mindestbestand. Bei einer Gruppe zählt die Summe ihrer Gegenstände; ein eigener Mindestbestand am
 * Gegenstand gilt zusätzlich.
 */
export async function leseFehlbestaende(tx: Leser): Promise<Fehlbestand[]> {
  const [gegenstaende, gruppen] = await Promise.all([
    tx.gegenstand.findMany({
      where: { OR: [{ mindestbestand: { not: null } }, { gruppe: { mindestbestand: { not: null } } }] },
      select: { id: true, name: true, mindestbestand: true, gruppeId: true, einheit: { select: { name: true, mehrzahl: true } } },
    }),
    tx.artikelgruppe.findMany({ where: { mindestbestand: { not: null } }, select: { id: true, name: true, mindestbestand: true } }),
  ]);
  const summen = await tx.exemplar.groupBy({
    by: ["gegenstandId"],
    where: { ausgebuchtAm: null, gegenstandId: { in: gegenstaende.map((g) => g.id) } },
    _sum: { menge: true },
  });
  const bestand = new Map(summen.map((s) => [s.gegenstandId, s._sum.menge?.toFixed() ?? "0"]));
  const mitBestand = gegenstaende
    .map((g) => ({ ...g, bestand: bestand.get(g.id) ?? "0" }))
    .sort((a, b) => namensOrdnung.compare(a.name, b.name));

  const eintraege: Fehlbestand[] = [];
  const pruefe = (e: Omit<Fehlbestand, "fehlt">) => {
    if (vergleiche(e.bestand, e.mindestbestand) < 0) eintraege.push({ ...e, fehlt: subtrahiere(e.mindestbestand, e.bestand) });
  };
  const nurAnzeige = ({ id, name, bestand }: (typeof mitBestand)[number]) => ({ id, name, bestand });
  for (const g of mitBestand) {
    if (!g.mindestbestand) continue;
    pruefe({ art: "gegenstand", id: g.id, name: g.name, bestand: g.bestand, mindestbestand: g.mindestbestand.toFixed(), einheit: g.einheit, gegenstaende: [nurAnzeige(g)] });
  }
  for (const gruppe of gruppen) {
    if (!gruppe.mindestbestand) continue;
    const mitglieder = mitBestand.filter((g) => g.gruppeId === gruppe.id);
    pruefe({
      art: "gruppe",
      id: gruppe.id,
      name: gruppe.name,
      bestand: mitglieder.reduce((summe, g) => addiere(summe, g.bestand), "0"),
      mindestbestand: gruppe.mindestbestand.toFixed(),
      einheit: mitglieder[0]?.einheit ?? null,
      gegenstaende: mitglieder.map(nurAnzeige),
    });
  }
  return eintraege.sort((a, b) => namensOrdnung.compare(a.name, b.name));
}

/** Bedingung auf `"Exemplar" e` und `"Gegenstand" g`: läuft innerhalb der Vorwarnzeit ab oder ist abgelaufen. */
export const sqlLaeuftAb = (heute: string) =>
  Prisma.sql`(e."ausgebuchtAm" IS NULL AND e."menge" > 0 AND e."ablaufAm" <= ${heute}::date + COALESCE(g."ablaufVorwarnTage", ${VORWARN_TAGE}::int))`;

export interface GegenstandKurz {
  id: string;
  name: string;
  einheit: EinheitName;
  gruppe: { id: string; name: string } | null;
  /** Summe der nicht ausgebuchten Exemplare */
  bestand: string;
  /** Orte mit ihrer Menge; ein Ort steht auch bei mehreren Exemplaren nur einmal da */
  orte: { ort: OrtAnzeige; menge: string }[];
  /** Frühestes Ablaufdatum, das schon Aufmerksamkeit braucht */
  ablauf: { am: string; stand: AblaufStand } | null;
  /** An wen etwas verliehen ist */
  verliehenAn: string[];
  nachkaufen: boolean;
  /** Id des Hauptfotos */
  bild: string | null;
}

/** Lädt Gegenstände in der Reihenfolge der Ids. */
export async function leseKurz(tx: Leser, ids: string[], heute: string): Promise<GegenstandKurz[]> {
  if (ids.length === 0) return [];
  const [gegenstaende, fehlbestaende] = await Promise.all([
    tx.gegenstand.findMany({
      where: { id: { in: ids } },
      include: {
        einheit: { select: { name: true, mehrzahl: true } },
        gruppe: { select: { id: true, name: true } },
        anhaenge: HAUPTFOTO,
        exemplare: { where: { ausgebuchtAm: null }, orderBy: { erstelltAm: "asc" }, include: { verleihe: { where: { zurueckAm: null } } } },
      },
    }),
    leseFehlbestaende(tx),
  ]);
  const knapp = new Set(fehlbestaende.flatMap((f) => f.gegenstaende.map((g) => g.id)));
  const anzeige = await leseOrtAnzeigen(tx, gegenstaende.flatMap((g) => g.exemplare));
  const nachId = new Map(gegenstaende.map((g) => [g.id, g]));
  return ids.flatMap((id) => {
    const g = nachId.get(id);
    if (!g) return [];
    const jeOrt = new Map<string, string>();
    for (const e of g.exemplare) jeOrt.set(exemplarOrt(e), addiere(jeOrt.get(exemplarOrt(e)) ?? "0", e.menge.toFixed()));
    const ablauf = g.exemplare
      .filter((e) => e.ablaufAm && e.menge.greaterThan(0))
      .map((e) => alsTag(e.ablaufAm!))
      .sort()[0];
    const stand = ablauf ? ablaufStand(ablauf, g.ablaufVorwarnTage, heute) : null;
    return {
      id: g.id,
      name: g.name,
      einheit: g.einheit,
      gruppe: g.gruppe,
      bestand: g.exemplare.reduce((summe, e) => addiere(summe, e.menge.toFixed()), "0"),
      orte: [...jeOrt].map(([s, menge]) => ({ ort: anzeige(s), menge })),
      ablauf: ablauf && stand ? { am: ablauf, stand } : null,
      verliehenAn: g.exemplare.flatMap((e) => e.verleihe.map((v) => v.an)),
      nachkaufen: knapp.has(g.id),
      bild: g.anhaenge[0]?.id ?? null,
    };
  });
}
