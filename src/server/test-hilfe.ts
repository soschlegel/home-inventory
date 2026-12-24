// Hilfen für Datenbank-Tests. Nur in *.test.ts verwenden.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeEach } from "vitest";
import type { Akteur, Rolle } from "@/server/access/regeln";
import { db } from "@/server/db";

/** true, wenn eine Test-Datenbank eingerichtet ist (Name endet auf _test). */
export const hatTestDatenbank = /_test(\?|$)/.test(process.env.DATABASE_URL_TEST ?? "");

/**
 * Die Anweisungen des Anfangsbestands: alles ab dem Kommentar „Anfangsbestand“ in der ersten Migration und in jeder, die ihn
 * später ergänzt.
 */
function anfangsbestand(): string[] {
  const ordner = join(process.cwd(), "prisma", "migrations");
  return readdirSync(ordner, { withFileTypes: true })
    .filter((eintrag) => eintrag.isDirectory())
    .map((eintrag) => readFileSync(join(ordner, eintrag.name, "migration.sql"), "utf8"))
    .filter((sql) => sql.includes("-- Anfangsbestand"))
    .flatMap((sql) => sql.slice(sql.indexOf("-- Anfangsbestand")).split(/;\r?\n/))
    .filter((anweisung) => /INSERT INTO|^\s*(--.*\s+)*UPDATE /.test(anweisung));
}

/** Leert vor jedem Test alle Tabellen, spielt den Anfangsbestand ein und trennt am Ende die Verbindung. */
export function mitFrischerDatenbank(): void {
  beforeEach(async () => {
    if (!hatTestDatenbank || process.env.DATABASE_URL !== process.env.DATABASE_URL_TEST) {
      throw new Error("Datenbank-Tests nur gegen DATABASE_URL_TEST (Name auf _test).");
    }
    const tabellen = await db.$queryRaw<{ name: string }[]>`
      SELECT quote_ident(tablename) AS name FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
    await db.$executeRawUnsafe(`TRUNCATE ${tabellen.map((t) => t.name).join(", ")} CASCADE`);
    for (const anweisung of anfangsbestand()) await db.$executeRawUnsafe(anweisung);
  });
  afterAll(async () => {
    await db.$disconnect();
  });
}

export function akteur(rolle: Rolle): Akteur {
  const name = rolle.toLowerCase();
  return { nutzer: { id: `nutzer-${name}`, email: `${name}@example.com`, name, rolle } };
}

/** Legt die Person zu `akteur(rolle)` an, damit Exemplare bei ihr sein können. */
export async function legeNutzerAn(rolle: Rolle): Promise<string> {
  const { id, email, name } = akteur(rolle).nutzer;
  await db.user.create({ data: { id, email, name, rolle } });
  return id;
}
