// Gegenstände: erfassen, ändern, löschen, Detail und Liste.

import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { AnhangAnzeige } from "@/lib/anhang";
import { ablaufStand, alsTag, heuteInBerlin, type AblaufStand } from "@/lib/datum";
import { addiere } from "@/lib/menge";
import { ortSchluessel, type OrtAnzeige } from "@/lib/ort";
import { suchWoerter } from "@/lib/suchtext";
import { KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { ANHAENGE } from "./intern/anhang";
import { leseFehlbestaende, leseKurz, sqlLaeuftAb, type Fehlbestand, type GegenstandKurz } from "./intern/bestand";
import { raeumeDateien } from "./intern/dateien";
import { GESCHAEFTE_ORDNUNG, raeumeHaken } from "./intern/einkaufsliste";
import { EXEMPLAR_ANGABEN } from "./intern/exemplar";
import * as feld from "./intern/felder";
import { schreibeGeschaefte } from "./intern/geschaeft";
import { pruefeGruppenEinheit } from "./intern/gruppe";
import { exemplarOrt, leseOrtAnzeigen, ORT_TABELLE, ortSpalten } from "./intern/orte";
import { SEITE, seitenzahl, type Seite } from "./intern/seiten";
import { alleWoerter, SUCHTEXT_TABELLE, trefferRang } from "./intern/suche";
import { sperreOrte, sperreZeile, transaktion } from "./intern/transaktion";

const FEHLT = "Diesen Gegenstand gibt es nicht mehr.";

const ANGABEN = {
  name: feld.name(200),
  beschreibung: feld.text(1000),
  barcode: feld.zeile(80),
  einheitId: feld.id("Bitte eine Einheit wählen."),
  gruppeId: feld.wahlweiseId,
  mindestbestand: feld.wahlweiseMenge,
  ablaufVorwarnTage: feld.tage,
  link: feld.link,
  notiz: feld.text(),
  /** „Gibt es bei“ */
  geschaeftIds: feld.ids,
};
const AENDERN = z.object(ANGABEN);
/** Beim Erfassen stehen Gegenstand und erstes Exemplar in einem Formular; `notiz` gehört dort zum Gegenstand. */
const ERFASSEN = z.object({ ...EXEMPLAR_ANGABEN, ...ANGABEN, menge: feld.menge, ort: feld.ort });

/** Neuer Gegenstand mit seinem ersten Exemplar. */
export async function erfasseGegenstand(akteur: Akteur, eingabe: unknown): Promise<{ id: string; exemplarId: string }> {
  verlangeSchreiben(akteur);
  const { ort, menge, zustand, seriennummer, kaufdatum, kaufpreisCent, kauflink, garantieBis, ablaufAm, geschaeftIds, ...gegenstand } = pruefe(ERFASSEN, eingabe);
  return transaktion(async (tx) => {
    await sperreOrte(tx, "benutzen");
    if (gegenstand.gruppeId) await sperreZeile(tx, "Artikelgruppe", gegenstand.gruppeId);
    const { id } = await tx.gegenstand.create({ data: gegenstand });
    if (gegenstand.gruppeId) await pruefeGruppenEinheit(tx, gegenstand.gruppeId, "gruppeId");
    if (geschaeftIds) await schreibeGeschaefte(tx, id, geschaeftIds);
    const exemplar = await tx.exemplar.create({
      data: { gegenstandId: id, menge, zustand, seriennummer, kaufdatum, kaufpreisCent, kauflink, garantieBis, ablaufAm, ...(await ortSpalten(tx, ort)) },
    });
    await auditEintrag(tx, akteur, "anlegen", "Gegenstand", id, { name: gegenstand.name, menge, exemplarId: exemplar.id });
    await raeumeHaken(tx);
    return { id, exemplarId: exemplar.id };
  });
}

/** Neuer Gegenstand ohne Exemplar, etwa eine unbekannte Ware beim Einkaufen: Bestand entsteht erst mit dem Einbuchen. */
export async function legeGegenstandAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const { geschaeftIds, ...daten } = pruefe(AENDERN, eingabe);
  return transaktion(async (tx) => {
    if (daten.gruppeId) await sperreZeile(tx, "Artikelgruppe", daten.gruppeId);
    const { id } = await tx.gegenstand.create({ data: daten });
    if (daten.gruppeId) await pruefeGruppenEinheit(tx, daten.gruppeId, "gruppeId");
    if (geschaeftIds) await schreibeGeschaefte(tx, id, geschaeftIds);
    await auditEintrag(tx, akteur, "anlegen", "Gegenstand", id, { name: daten.name });
    return { id };
  });
}

export async function aktualisiereGegenstand(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { geschaeftIds, ...daten } = pruefe(AENDERN, eingabe);
  await transaktion(async (tx) => {
    const vorab = await tx.gegenstand.findUnique({ where: { id }, select: { gruppeId: true } });
    if (!vorab) throw new NichtGefundenFehler(FEHLT);
    const gruppeId = daten.gruppeId === undefined ? vorab.gruppeId : daten.gruppeId;
    if (gruppeId) await sperreZeile(tx, "Artikelgruppe", gruppeId);
    const { count } = await tx.gegenstand.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    if (count === 0) throw new KonfliktFehler();
    if (gruppeId) await pruefeGruppenEinheit(tx, gruppeId, "gruppeId");
    if (geschaeftIds) await schreibeGeschaefte(tx, id, geschaeftIds);
    await auditEintrag(tx, akteur, "aendern", "Gegenstand", id, { name: daten.name });
    await raeumeHaken(tx);
  });
}

/**
 * Löscht einen Gegenstand mit allen Exemplaren. Sind noch welche vorhanden, muss `bestaetigteAnzahl` ihre genaue Zahl nennen:
 * Kam inzwischen eins dazu, wird nichts gelöscht. Fotos und Dokumente gehen mit.
 */
export async function loescheGegenstand(akteur: Akteur, id: string, bestaetigteAnzahl?: unknown): Promise<void> {
  verlangeVerwalten(akteur);
  const dateien = await transaktion(async (tx) => {
    // Hält alles auf, was gleichzeitig ein Exemplar anlegt oder teilt; sonst stimmte die bestätigte Anzahl nicht mehr.
    await sperreOrte(tx, "aendern");
    if (!(await sperreZeile(tx, "Gegenstand", id))) throw new NichtGefundenFehler(FEHLT);
    const exemplare = await tx.exemplar.findMany({ where: { gegenstandId: id }, include: { verleihe: { where: { zurueckAm: null } } } });
    const verliehen = exemplare.flatMap((e) => e.verleihe);
    if (verliehen.length > 0) throw new RegelFehler(`Verliehen an ${verliehen[0].an}: kann erst nach der Rückgabe gelöscht werden.`);
    const vorhanden = exemplare.filter((e) => !e.ausgebuchtAm).length;
    if (vorhanden > 0 && Number(bestaetigteAnzahl ?? 0) !== vorhanden) {
      throw new RegelFehler(
        `Es ${vorhanden === 1 ? "ist noch 1 Exemplar" : `sind noch ${vorhanden} Exemplare`} vorhanden. Löschen geht nur mit ausdrücklicher Bestätigung dieser Anzahl.`,
      );
    }
    const anhaenge = await tx.anhang.findMany({ where: { OR: [{ gegenstandId: id }, { exemplar: { gegenstandId: id } }] }, select: { sha256: true } });
    const { name } = await tx.gegenstand.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Gegenstand", id, { name, exemplare: exemplare.length, vorhanden, anhaenge: anhaenge.length });
    return anhaenge.map((a) => a.sha256);
  });
  await raeumeDateien(dateien);
}

export interface ExemplarDetail {
  id: string;
  version: number;
  menge: string;
  ort: OrtAnzeige;
  zustand: "NEU" | "GUT" | "ABGENUTZT" | "DEFEKT" | null;
  seriennummer: string | null;
  kaufdatum: string | null;
  kaufpreisCent: number | null;
  kauflink: string | null;
  garantieBis: string | null;
  ablaufAm: string | null;
  ablaufStand: AblaufStand | null;
  notiz: string | null;
  /** Kalendertag */
  ausgebuchtAm: string | null;
  verliehen: { an: string; seit: string; bis: string | null } | null;
  anhaenge: AnhangAnzeige[];
}

/** Ein Gegenstand mit allen Exemplaren, vorhandene und ausgebuchte getrennt. */
export async function ladeGegenstand(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const g = await db.gegenstand.findUnique({
    where: { id },
    include: {
      einheit: { select: { id: true, name: true, mehrzahl: true } },
      gruppe: { select: { id: true, name: true } },
      geschaefte: { select: { geschaeft: { select: { id: true, name: true } } }, orderBy: [{ geschaeft: { reihenfolge: "asc" } }, { geschaeft: { name: "asc" } }] },
      posten: { where: { erledigtAm: null, vonHand: true }, select: { id: true } },
      anhaenge: ANHAENGE,
      exemplare: { orderBy: [{ erstelltAm: "asc" }, { id: "asc" }], include: { anhaenge: ANHAENGE, verleihe: { where: { zurueckAm: null } } } },
    },
  });
  if (!g) throw new NichtGefundenFehler(FEHLT);
  const [anzeige, fehlbestaende] = await Promise.all([leseOrtAnzeigen(db, g.exemplare), leseFehlbestaende(db)]);
  const heute = heuteInBerlin();
  const tag = (d: Date | null) => (d ? alsTag(d) : null);
  const alle = g.exemplare.map((e): ExemplarDetail => {
    const ablaufAm = tag(e.ablaufAm);
    return {
      id: e.id,
      version: e.version,
      menge: e.menge.toFixed(),
      ort: anzeige(exemplarOrt(e)),
      zustand: e.zustand,
      seriennummer: e.seriennummer,
      kaufdatum: tag(e.kaufdatum),
      kaufpreisCent: e.kaufpreisCent,
      kauflink: e.kauflink,
      garantieBis: tag(e.garantieBis),
      ablaufAm,
      ablaufStand: ablaufAm && e.menge.greaterThan(0) ? ablaufStand(ablaufAm, g.ablaufVorwarnTage, heute) : null,
      notiz: e.notiz,
      ausgebuchtAm: e.ausgebuchtAm ? heuteInBerlin(e.ausgebuchtAm) : null,
      verliehen: e.verleihe[0] ? { an: e.verleihe[0].an, seit: alsTag(e.verleihe[0].verliehenAm), bis: tag(e.verleihe[0].rueckgabeGeplant) } : null,
      anhaenge: e.anhaenge,
    };
  });
  const exemplare = alle.filter((e) => !e.ausgebuchtAm);
  return {
    id: g.id,
    version: g.version,
    name: g.name,
    beschreibung: g.beschreibung,
    barcode: g.barcode,
    einheit: g.einheit,
    gruppe: g.gruppe,
    geschaefte: g.geschaefte.map((x) => x.geschaeft),
    /** von Hand auf die Einkaufsliste gesetzt */
    aufListe: g.posten.length > 0,
    mindestbestand: g.mindestbestand?.toFixed() ?? null,
    ablaufVorwarnTage: g.ablaufVorwarnTage,
    link: g.link,
    notiz: g.notiz,
    anhaenge: g.anhaenge,
    erfasstAm: heuteInBerlin(g.erstelltAm),
    bestand: exemplare.reduce((summe, e) => addiere(summe, e.menge), "0"),
    exemplare,
    ausgebucht: alle.filter((e) => e.ausgebuchtAm).sort((a, b) => b.ausgebuchtAm!.localeCompare(a.ausgebuchtAm!)),
    /** Unterschrittene Mindestbestände, die diesen Gegenstand betreffen (eigener und der seiner Gruppe) */
    fehlbestaende: fehlbestaende.filter((f): f is Fehlbestand => (f.art === "gegenstand" ? f.id === g.id : f.id === g.gruppeId)),
    heute,
  };
}

export type GegenstandDetail = Awaited<ReturnType<typeof ladeGegenstand>>;

export type Hinweis = "ablauf" | "nachkaufen" | "verliehen";
export type Sortierung = "name" | "neu" | "ablauf";

export interface GegenstandFilter {
  suche?: string;
  /** Ortsschlüssel (Räume und Lagerorte samt Unterorten) oder „ohne“ */
  ort?: string;
  gruppeId?: string;
  hinweis?: Hinweis;
  /** Ohne Angabe: bei einer Suche die besten Treffer zuerst, sonst nach Namen */
  sortierung?: Sortierung;
  seite?: number;
  /** Höchstens 50 */
  jeSeite?: number;
}

/** Gegenstände gefiltert, sortiert und seitenweise, mit der Zahl aller Treffer. */
export async function listeGegenstaende(akteur: Akteur, filter: GegenstandFilter = {}): Promise<Seite<GegenstandKurz>> {
  verlangeLesen(akteur);
  const heute = heuteInBerlin();
  const woerter = suchWoerter(filter.suche ?? "");
  const seite = seitenzahl(filter.seite);
  const jeSeite = Math.min(Math.max(filter.jeSeite ?? SEITE, 1), SEITE);

  const exemplarOrte = Prisma.sql`
    "Exemplar" e LEFT JOIN ort o ON o.schluessel = CASE WHEN e."lagerortId" IS NOT NULL THEN 'lagerort:' || e."lagerortId" ELSE 'raum:' || e."raumId" END`;
  const bedingungen = [Prisma.sql`TRUE`];
  if (woerter.length > 0) bedingungen.push(alleWoerter("alles", woerter));
  if (filter.ort === "ohne") {
    bedingungen.push(Prisma.sql`EXISTS (SELECT 1 FROM "Exemplar" e WHERE e."gegenstandId" = g."id" AND e."ausgebuchtAm" IS NULL AND num_nonnulls(e."lagerortId", e."raumId", e."beiNutzerId") = 0)`);
  } else if (filter.ort) {
    bedingungen.push(Prisma.sql`EXISTS (SELECT 1 FROM ${exemplarOrte} WHERE e."gegenstandId" = g."id" AND e."ausgebuchtAm" IS NULL
      AND (${filter.ort} = ANY(o.kette) OR ${ortSchluessel("person", "")} || e."beiNutzerId" = ${filter.ort}))`);
  }
  if (filter.gruppeId) bedingungen.push(Prisma.sql`g."gruppeId" = ${filter.gruppeId}`);
  if (filter.hinweis === "ablauf") bedingungen.push(Prisma.sql`EXISTS (SELECT 1 FROM "Exemplar" e WHERE e."gegenstandId" = g."id" AND ${sqlLaeuftAb(heute)})`);
  if (filter.hinweis === "verliehen") {
    bedingungen.push(Prisma.sql`EXISTS (SELECT 1 FROM "Exemplar" e JOIN "Verleih" v ON v."exemplarId" = e."id" AND v."zurueckAm" IS NULL
      WHERE e."gegenstandId" = g."id" AND e."ausgebuchtAm" IS NULL)`);
  }
  if (filter.hinweis === "nachkaufen") {
    const ids = [...new Set((await leseFehlbestaende(db)).flatMap((f) => f.gegenstaende.map((g) => g.id)))];
    bedingungen.push(Prisma.sql`g."id" = ANY(${ids})`);
  }

  const nachName = Prisma.sql`g."name" COLLATE "de-x-icu", g."id"`;
  const ordnung =
    filter.sortierung === "neu"
      ? Prisma.sql`g."erstelltAm" DESC, g."id" DESC`
      : filter.sortierung === "ablauf"
        ? Prisma.sql`(SELECT min(e."ablaufAm") FROM "Exemplar" e WHERE e."gegenstandId" = g."id" AND e."ausgebuchtAm" IS NULL AND e."menge" > 0) NULLS LAST, ${nachName}`
        : woerter.length > 0 && !filter.sortierung
          ? Prisma.sql`${trefferRang(woerter)}, ${nachName}`
          : nachName;
  const suchtext = woerter.length > 0;
  const zeilen = await db.$queryRaw<{ id: string; gesamt: number }[]>`
    WITH RECURSIVE ${ORT_TABELLE}${suchtext ? Prisma.sql`, ${SUCHTEXT_TABELLE}` : Prisma.empty}
    SELECT g."id", count(*) OVER ()::int AS gesamt
    FROM "Gegenstand" g ${suchtext ? Prisma.sql`JOIN suchtext s ON s."id" = g."id"` : Prisma.empty}
    WHERE ${Prisma.join(bedingungen, " AND ")}
    ORDER BY ${ordnung}
    LIMIT ${jeSeite} OFFSET ${(seite - 1) * jeSeite}`;
  // Eine Seite hinter dem Ende hat keine Zeile, die die Gesamtzahl trägt.
  if (zeilen.length === 0 && seite > 1) return listeGegenstaende(akteur, { ...filter, seite: 1 });
  return { eintraege: await leseKurz(db, zeilen.map((z) => z.id), heute), gesamt: zeilen[0]?.gesamt ?? 0, seite, jeSeite };
}

/** Vorhandene Gegenstände, die der eingegebene Name meinen könnte (höchstens fünf, die besten zuerst). */
export async function findeAehnliche(akteur: Akteur, name: string): Promise<GegenstandKurz[]> {
  verlangeLesen(akteur);
  const woerter = suchWoerter(name);
  if (woerter.join("").length < 3) return [];
  // Auch anders herum: „Batterien AA Varta“ trifft das vorhandene „Batterien AA“.
  const ganz = Prisma.sql`array_to_string(ARRAY[${Prisma.join(woerter)}]::text[], ' ')`;
  const zeilen = await db.$queryRaw<{ id: string }[]>`
    WITH RECURSIVE ${ORT_TABELLE}, ${SUCHTEXT_TABELLE}, eingabe AS (SELECT ${ganz} AS text)
    SELECT g."id" FROM "Gegenstand" g JOIN suchtext s ON s."id" = g."id", eingabe
    WHERE ${alleWoerter("name", woerter)} OR (length(g."name") >= 4 AND starts_with(lower(eingabe.text), lower(g."name") || ' '))
    ORDER BY ${trefferRang(woerter)}, g."name" COLLATE "de-x-icu", g."id"
    LIMIT 5`;
  return leseKurz(db, zeilen.map((z) => z.id), heuteInBerlin());
}

/** Einheiten, Gruppen und Geschäfte für Formulare; „Stück“ steht vorn, weil es meistens passt. */
export async function ladeFormularListen(akteur: Akteur) {
  verlangeLesen(akteur);
  const [einheiten, gruppen, geschaefte] = await Promise.all([
    db.$queryRaw<{ id: string; name: string; mehrzahl: string | null }[]>`
      SELECT "id", "name", "mehrzahl" FROM "Einheit" ORDER BY "schluessel" <> 'stueck', "name" COLLATE "de-x-icu"`,
    db.$queryRaw<{ id: string; name: string }[]>`SELECT "id", "name" FROM "Artikelgruppe" ORDER BY "name" COLLATE "de-x-icu"`,
    db.geschaeft.findMany({ orderBy: GESCHAEFTE_ORDNUNG, select: { id: true, name: true } }),
  ]);
  return { einheiten, gruppen, geschaefte };
}
