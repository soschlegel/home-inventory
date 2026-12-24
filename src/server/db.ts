import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Die Verbindung wird erst bei der ersten Abfrage aufgebaut; beim Build muss DATABASE_URL nicht gesetzt sein.
function erzeugeClient() {
  return new PrismaClient({
    // Ohne JIT: Postgres überschätzt rekursive Abfragen (Ortspfade) und übersetzt sie sonst über eine Sekunde lang, obwohl sie in
    // Millisekunden fertig wären.
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? "", options: "-c jit=off" }),
  });
}

const globalFuerPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Gemeinsamer Prisma-Client. Nur innerhalb von `src/server/` verwenden. */
export const db = globalFuerPrisma.prisma ?? erzeugeClient();

if (process.env.NODE_ENV !== "production") globalFuerPrisma.prisma = db;

/** Transaktions-Client, wie ihn `db.$transaction(async (tx) => …)` übergibt. */
export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
