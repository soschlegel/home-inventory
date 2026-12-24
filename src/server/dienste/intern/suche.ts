// Suche über Gegenstände in SQL: alle Wörter müssen vorkommen, verteilt über Name, Beschreibung, Barcode, Gruppe und Ort. Wörter
// werden mit strpos gesucht, nicht mit LIKE; % und _ sind darum gewöhnliche Zeichen.

import { Prisma } from "@/generated/prisma/client";
import { ERSETZUNGEN, mitUmlautPaar, ohneUmlaut } from "@/lib/suchtext";

/** Wie `mitUmlautPaar` */
export const sqlUmlautPaar = (text: Prisma.Sql) =>
  Prisma.sql`replace(replace(replace(replace(translate(lower(${text}), ${ERSETZUNGEN.akzente}, ${ERSETZUNGEN.ohneAkzent}), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss')`;

/** Wie `ohneUmlaut` */
export const sqlOhneUmlaut = (text: Prisma.Sql) =>
  Prisma.sql`replace(translate(lower(${text}), ${`${ERSETZUNGEN.akzente}äöü`}, ${`${ERSETZUNGEN.ohneAkzent}aou`}), 'ß', 'ss')`;

/**
 * Hilfstabelle `suchtext` mit Name und Gesamttext je Gegenstand in beiden Schreibweisen; setzt `ort` (ORT_TABELLE) voraus. Nur
 * nicht ausgebuchte Exemplare geben ihren Ort dazu.
 */
export const SUCHTEXT_TABELLE = Prisma.sql`
  suchtext AS (
    SELECT t."id", ${sqlUmlautPaar(Prisma.sql`t.name`)} AS name1, ${sqlOhneUmlaut(Prisma.sql`t.name`)} AS name2,
           ${sqlUmlautPaar(Prisma.sql`t.alles`)} AS alles1, ${sqlOhneUmlaut(Prisma.sql`t.alles`)} AS alles2
    FROM (
      SELECT g."id", g."name" AS name,
             concat_ws(E'\n', g."name", g."beschreibung", g."barcode", gr."name", string_agg(DISTINCT COALESCE(array_to_string(o.pfad, ' '), u."name", u."email"), E'\n')) AS alles
      FROM "Gegenstand" g
      LEFT JOIN "Artikelgruppe" gr ON gr."id" = g."gruppeId"
      LEFT JOIN "Exemplar" e ON e."gegenstandId" = g."id" AND e."ausgebuchtAm" IS NULL
      LEFT JOIN ort o ON o.schluessel = CASE WHEN e."lagerortId" IS NOT NULL THEN 'lagerort:' || e."lagerortId" ELSE 'raum:' || e."raumId" END
      LEFT JOIN "User" u ON u."id" = e."beiNutzerId"
      GROUP BY g."id", gr."name"
    ) t
  )`;

const kommtVor = (feld: "name" | "alles", wort: string) =>
  Prisma.sql`(strpos(${Prisma.raw(`s.${feld}1`)}, ${mitUmlautPaar(wort)}) > 0 OR strpos(${Prisma.raw(`s.${feld}2`)}, ${ohneUmlaut(wort)}) > 0)`;

/** Bedingung auf `suchtext s`: jedes Wort kommt vor. */
export const alleWoerter = (feld: "name" | "alles", woerter: string[]) =>
  Prisma.sql`(${Prisma.join(woerter.map((w) => kommtVor(feld, w)), " AND ")})`;

/** Rang eines Treffers, kleiner ist besser: Name genau, Name beginnt so, alle Wörter im Namen, ein Wort im Namen, sonst. */
export function trefferRang(woerter: string[]): Prisma.Sql {
  const paar = mitUmlautPaar(woerter.join(" "));
  const ohne = ohneUmlaut(woerter.join(" "));
  return Prisma.sql`CASE
    WHEN s.name1 = ${paar} OR s.name2 = ${ohne} THEN 0
    WHEN starts_with(s.name1, ${paar}) OR starts_with(s.name2, ${ohne}) THEN 1
    WHEN ${alleWoerter("name", woerter)} THEN 2
    WHEN ${Prisma.join(woerter.map((w) => kommtVor("name", w)), " OR ")} THEN 3
    ELSE 4 END`;
}
