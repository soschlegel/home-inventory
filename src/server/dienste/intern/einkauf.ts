// Bausteine des Einbuchens: üblicher Ort, passendes Exemplar, Abgleich des Entwurfs mit der Einkaufsliste.

import { Prisma, type Einkaufsposten } from "@/generated/prisma/client";
import { vergleiche } from "@/lib/menge";
import type { db, Tx } from "@/server/db";
import { exemplarOrt } from "./orte";

type Leser = Tx | typeof db;

const imHaus = (e: { lagerortId: string | null; raumId: string | null }) => e.lagerortId !== null || e.raumId !== null;

/**
 * Zuletzt üblicher Ort je Gegenstand (Ortsschlüssel, fehlt ohne Anhalt): wo das zuletzt Gekaufte liegt, sonst das neueste
 * Exemplar, sonst wo Sorten derselben Gruppe liegen. Personen zählen nicht als Ort zum Einräumen.
 */
export async function leseUeblicheOrte(tx: Leser, gegenstandIds: string[]): Promise<Map<string, string>> {
  if (gegenstandIds.length === 0) return new Map();
  const gefragt = await tx.gegenstand.findMany({ where: { id: { in: gegenstandIds } }, select: { id: true, gruppeId: true } });
  const gruppen = gefragt.flatMap((g) => g.gruppeId ?? []);
  const alle = await tx.gegenstand.findMany({
    where: { OR: [{ id: { in: gegenstandIds } }, { gruppeId: { in: gruppen } }] },
    select: {
      id: true,
      gruppeId: true,
      exemplare: { orderBy: { erstelltAm: "desc" }, select: { lagerortId: true, raumId: true, ausgebuchtAm: true, erstelltAm: true } },
      einkaufzeilen: {
        where: { einkauf: { stand: "GEBUCHT" } },
        orderBy: { einkauf: { gebuchtAm: "desc" } },
        take: 1,
        select: { lagerortId: true, raumId: true, einkauf: { select: { gebuchtAm: true } }, exemplar: { select: { lagerortId: true, raumId: true, ausgebuchtAm: true } } },
      },
    },
  });
  const eigener = new Map<string, { ort: string; seit: number }>();
  for (const g of alle) {
    const kauf = g.einkaufzeilen[0];
    // Seit dem Kauf umgelagert: Der neue Platz gilt.
    const platz = kauf && (kauf.exemplar && !kauf.exemplar.ausgebuchtAm && imHaus(kauf.exemplar) ? kauf.exemplar : imHaus(kauf) ? kauf : null);
    const da = g.exemplare.filter(imHaus);
    const exemplar = da.find((e) => !e.ausgebuchtAm) ?? da[0];
    if (platz) eigener.set(g.id, { ort: exemplarOrt(platz), seit: kauf.einkauf.gebuchtAm?.getTime() ?? 0 });
    else if (exemplar) eigener.set(g.id, { ort: exemplarOrt(exemplar), seit: exemplar.erstelltAm.getTime() });
  }
  const orte = new Map<string, string>();
  for (const g of gefragt) {
    const geschwister = alle.filter((x) => g.gruppeId && x.gruppeId === g.gruppeId).flatMap((x) => eigener.get(x.id) ?? []);
    const ort = eigener.get(g.id) ?? geschwister.sort((a, b) => b.seit - a.seit)[0];
    if (ort) orte.set(g.id, ort.ort);
  }
  return orte;
}

interface Ziel {
  lagerortId: string | null;
  raumId: string | null;
  beiNutzerId: string | null;
}

/**
 * Exemplar, dessen Menge ein Einkauf erhöhen darf, damit die Liste nicht mit jedem Einkauf wächst: am Zielort, nicht verliehen, ohne
 * Angaben, die nur für das alte Stück gelten, und mit gleichem Ablaufdatum. Ein leeres (Menge 0) passt mit jedem Ablaufdatum. Was
 * abgenutzt oder defekt ist, nimmt nichts Neues auf. Vorher den Gegenstand sperren.
 */
export async function findePassendesExemplar(tx: Tx, gegenstandId: string, ziel: Ziel, ablaufAm: Date | null) {
  await tx.$queryRaw`SELECT 1 FROM "Exemplar" WHERE "gegenstandId" = ${gegenstandId} AND "ausgebuchtAm" IS NULL ORDER BY "id" FOR UPDATE`;
  const passende = await tx.exemplar.findMany({
    where: {
      gegenstandId, ...ziel, ausgebuchtAm: null, seriennummer: null, kaufdatum: null, kaufpreisCent: null, kauflink: null, garantieBis: null,
      OR: [{ zustand: null }, { zustand: { in: ["NEU", "GUT"] } }],
      verleihe: { none: { zurueckAm: null } },
      anhaenge: { none: {} },
      AND: { OR: [{ ablaufAm }, { menge: 0 }] },
    },
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
  });
  const gleich = passende.filter((e) => (e.ablaufAm?.getTime() ?? null) === (ablaufAm?.getTime() ?? null));
  return gleich.find((e) => vergleiche(e.menge.toFixed(), "0") > 0) ?? gleich[0] ?? passende[0] ?? null;
}

/** Schließt Posten ab, in fester Reihenfolge gesperrt. */
export async function erledigePosten(tx: Tx, einkaufId: string, bedingung: Prisma.EinkaufspostenWhereInput): Promise<void> {
  const offene: Pick<Einkaufsposten, "id">[] = await tx.einkaufsposten.findMany({ where: { AND: [bedingung, { erledigtAm: null }] }, select: { id: true }, orderBy: { id: "asc" } });
  if (offene.length === 0) return;
  const ids = offene.map((p) => p.id);
  await tx.$queryRaw`SELECT 1 FROM "Einkaufsposten" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR UPDATE`;
  await tx.einkaufsposten.updateMany({ where: { id: { in: ids }, erledigtAm: null }, data: { erledigtAm: new Date(), einkaufId, version: { increment: 1 } } });
}
