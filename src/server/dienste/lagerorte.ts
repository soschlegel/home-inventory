// Lagerorte (Schrank, Fach, Kiste …), beliebig tief verschachtelt, und der Baum aller Orte.

import { randomInt } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { ablaufStand, alsTag, heuteInBerlin, type AblaufStand } from "@/lib/datum";
import type { EinheitName } from "@/lib/menge";
import { ortSchluessel, type OrtAnzeige, type OrtDaten, type OrtZiel } from "@/lib/ort";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { ANHAENGE, HAUPTFOTO } from "./intern/anhang";
import { raeumeDateien } from "./intern/dateien";
import * as feld from "./intern/felder";
import { exemplarOrt, leseOrtAnzeigen, leseOrte, ORT_TABELLE, personName } from "./intern/orte";
import { SEITE, seitenzahl, type Seite } from "./intern/seiten";
import { sperreOrte, transaktion } from "./intern/transaktion";

const FEHLT = "Diesen Ort gibt es nicht mehr.";
const ANGABEN = { name: feld.name(), artId: feld.wahlweiseId, beschreibung: feld.text(500), notiz: feld.text() };
const NEU = z.object({ ...ANGABEN, liegtIn: feld.ort });
const AENDERN = z.object(ANGABEN);

/** Ohne verwechselbare Zeichen: kein 0/O, 1/I/L */
const KENNUNG_ZEICHEN = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const KENNUNG_VERSUCHE = 5;

function neueKennung(): string {
  return Array.from({ length: 6 }, () => KENNUNG_ZEICHEN[randomInt(KENNUNG_ZEICHEN.length)]).join("");
}

/** Alle Orte als Baum in einer Liste, dazu Personen, Standorte und Arten: alles, was „Ort wählen“ braucht. */
export async function ladeOrte(akteur: Akteur): Promise<OrtDaten> {
  verlangeLesen(akteur);
  const [orte, nutzer, standorte, arten] = await Promise.all([
    leseOrte(db),
    db.user.findMany({ select: { id: true, name: true, email: true } }),
    db.standort.findMany({ orderBy: [{ reihenfolge: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.lagerortArt.findMany({ orderBy: { erstelltAm: "asc" }, select: { id: true, name: true, symbol: true, farbe: true } }),
  ]);
  const personen = nutzer.map((n) => ({ id: n.id, name: personName(n) })).sort((a, b) => a.name.localeCompare(b.name, "de"));
  return { orte, personen, standorte, arten };
}

export async function ladeLagerort(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const ort = await db.lagerort.findUnique({
    where: { id },
    select: { id: true, name: true, artId: true, beschreibung: true, notiz: true, raumId: true, elternId: true, version: true, anhaenge: ANHAENGE },
  });
  if (!ort) throw new NichtGefundenFehler(FEHLT);
  return ort;
}

export interface InhaltEintrag {
  exemplarId: string;
  version: number;
  gegenstandId: string;
  name: string;
  menge: string;
  einheit: EinheitName;
  seriennummer: string | null;
  ort: OrtAnzeige;
  ablauf: { am: string; stand: AblaufStand } | null;
  verliehenAn: string | null;
  /** Id des Hauptfotos des Gegenstands */
  bild: string | null;
}

/** Nicht ausgebuchte Exemplare in einem Raum oder Lagerort, auf Wunsch samt allen Unterorten; seitenweise. */
export async function ladeInhalt(akteur: Akteur, ort: OrtZiel, optionen: { samtUnterorten?: boolean; seite?: number } = {}): Promise<Seite<InhaltEintrag>> {
  verlangeLesen(akteur);
  const schluessel = ortSchluessel(ort.art, ort.id);
  const seite = seitenzahl(optionen.seite);
  const bedingung = optionen.samtUnterorten ? Prisma.sql`${schluessel} = ANY(o.kette)` : Prisma.sql`o.schluessel = ${schluessel}`;
  const zeilen = await db.$queryRaw<{ id: string; gesamt: number }[]>`
    WITH RECURSIVE ${ORT_TABELLE}
    SELECT e."id", count(*) OVER ()::int AS gesamt
    FROM "Exemplar" e
    JOIN "Gegenstand" g ON g."id" = e."gegenstandId"
    JOIN ort o ON o.schluessel = CASE WHEN e."lagerortId" IS NOT NULL THEN 'lagerort:' || e."lagerortId" ELSE 'raum:' || e."raumId" END
    WHERE e."ausgebuchtAm" IS NULL AND ${bedingung}
    ORDER BY g."name" COLLATE "de-x-icu", e."erstelltAm", e."id"
    LIMIT ${SEITE} OFFSET ${(seite - 1) * SEITE}`;
  const exemplare = await db.exemplar.findMany({
    where: { id: { in: zeilen.map((z) => z.id) } },
    include: { gegenstand: { include: { einheit: { select: { name: true, mehrzahl: true } }, anhaenge: HAUPTFOTO } }, verleihe: { where: { zurueckAm: null } } },
  });
  const anzeige = await leseOrtAnzeigen(db, exemplare);
  const nachId = new Map(exemplare.map((e) => [e.id, e]));
  const heute = heuteInBerlin();
  const eintraege = zeilen.flatMap(({ id }): InhaltEintrag[] => {
    const e = nachId.get(id);
    if (!e) return [];
    const am = e.ablaufAm && e.menge.greaterThan(0) ? alsTag(e.ablaufAm) : null;
    const stand = am ? ablaufStand(am, e.gegenstand.ablaufVorwarnTage, heute) : null;
    return [
      {
        exemplarId: e.id,
        version: e.version,
        gegenstandId: e.gegenstandId,
        name: e.gegenstand.name,
        menge: e.menge.toFixed(),
        einheit: e.gegenstand.einheit,
        seriennummer: e.seriennummer,
        ort: anzeige(exemplarOrt(e)),
        ablauf: am && stand ? { am, stand } : null,
        verliehenAn: e.verleihe[0]?.an ?? null,
        bild: e.gegenstand.anhaenge[0]?.id ?? null,
      },
    ];
  });
  // Eine Seite hinter dem Ende hat keine Zeile, die die Gesamtzahl trägt.
  if (zeilen.length === 0 && seite > 1) return ladeInhalt(akteur, ort, { ...optionen, seite: 1 });
  return { eintraege, gesamt: zeilen[0]?.gesamt ?? 0, seite, jeSeite: SEITE };
}

/** Raum und Elternort zu einem Ziel; das Ziel ist ein Raum oder ein Lagerort. */
async function platz(tx: Tx, ziel: OrtZiel | null): Promise<{ raumId: string; elternId: string | null }> {
  if (ziel?.art === "raum") {
    if (await tx.raum.findUnique({ where: { id: ziel.id }, select: { id: true } })) return { raumId: ziel.id, elternId: null };
  } else if (ziel?.art === "lagerort") {
    const eltern = await tx.lagerort.findUnique({ where: { id: ziel.id }, select: { raumId: true } });
    if (eltern) return { raumId: eltern.raumId, elternId: ziel.id };
  } else {
    throw new EingabeFehler({ liegtIn: "Bitte einen Raum oder einen Lagerort wählen." });
  }
  throw new RegelFehler("Diesen Ort gibt es nicht mehr. Bitte einen anderen wählen.");
}

/** `kennungen` nur für Tests: liefert die Kennung je Versuch. */
export async function legeLagerortAn(akteur: Akteur, eingabe: unknown, kennungen: () => string = neueKennung): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const { liegtIn, ...daten } = pruefe(NEU, eingabe);
  for (let versuch = 1; ; versuch++) {
    try {
      return await transaktion(async (tx) => {
        await sperreOrte(tx, "benutzen");
        const { id } = await tx.lagerort.create({ data: { ...daten, ...(await platz(tx, liegtIn)), kennung: kennungen() } });
        await auditEintrag(tx, akteur, "anlegen", "Lagerort", id, { name: daten.name });
        return { id };
      });
    } catch (fehler) {
      // Einzige Eindeutigkeit, die ein neuer Lagerort verletzen kann, ist seine Kennung.
      if (!istDoppelt(fehler) || versuch >= KENNUNG_VERSUCHE) throw fehler;
    }
  }
}

export async function aktualisiereLagerort(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(AENDERN, eingabe);
  await transaktion(async (tx) => {
    await sperreOrte(tx, "benutzen");
    const { count } = await tx.lagerort.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.lagerort.findUnique({ where: { id } }), FEHLT);
    await auditEintrag(tx, akteur, "aendern", "Lagerort", id, { name: daten.name });
  });
}

/** Hängt einen Lagerort mit allem, was darin ist, in einen anderen Raum oder Lagerort. */
export async function haengeLagerortUm(akteur: Akteur, id: string, baseVersion: unknown, ziel: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { liegtIn } = pruefe(z.object({ liegtIn: feld.ort }), { liegtIn: ziel });
  await transaktion(async (tx) => {
    await sperreOrte(tx, "aendern");
    const ort = await tx.lagerort.findUnique({ where: { id } });
    if (!ort) throw new NichtGefundenFehler(FEHLT);
    if (ort.version !== version) throw new KonfliktFehler();
    const neu = await platz(tx, liegtIn);
    if (neu.elternId) {
      const [{ kreis }] = await tx.$queryRaw<{ kreis: boolean }[]>`
        WITH RECURSIVE ${ORT_TABELLE}
        SELECT EXISTS (SELECT 1 FROM ort WHERE "lagerortId" = ${neu.elternId} AND ${ortSchluessel("lagerort", id)} = ANY(kette)) AS kreis`;
      if (kreis) throw new RegelFehler(`„${ort.name}“ kann nicht in sich selbst oder in einen eigenen Unterort.`);
    }
    if (neu.raumId === ort.raumId && neu.elternId === ort.elternId) throw new RegelFehler(`„${ort.name}“ liegt schon dort.`);
    // Den Raum der Unterorte zieht der Fremdschlüssel nach.
    await tx.lagerort.update({ where: { id }, data: { ...neu, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "umhaengen", "Lagerort", id, { name: ort.name, von: { raumId: ort.raumId, elternId: ort.elternId }, nach: neu });
  });
}

/** Nur leer: ohne Unterorte und ohne nicht ausgebuchte Exemplare. Fotos und Dokumente des Orts gehen mit. */
export async function loescheLagerort(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  const dateien = await transaktion(async (tx) => {
    await sperreOrte(tx, "aendern");
    const ort = await tx.lagerort.findUnique({
      where: { id },
      include: { _count: { select: { unterorte: true, exemplare: { where: { ausgebuchtAm: null } } } } },
    });
    if (!ort) throw new NichtGefundenFehler(FEHLT);
    pruefeLoeschbar(`Der Lagerort „${ort.name}“`, [
      [ort._count.unterorte, "Unterort", "Unterorte"],
      [ort._count.exemplare, "Exemplar", "Exemplare"],
    ], true);
    const anhaenge = await tx.anhang.findMany({ where: { lagerortId: id }, select: { sha256: true } });
    await tx.lagerort.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Lagerort", id, { name: ort.name, anhaenge: anhaenge.length });
    return anhaenge.map((a) => a.sha256);
  });
  await raeumeDateien(dateien);
}
