import type { Prisma } from "@/generated/prisma/client";
import type { Akteur } from "@/server/access/regeln";
import type { Tx } from "@/server/db";

/**
 * Schreibt einen AuditLog-Eintrag. In schreibenden Diensten innerhalb derselben Transaktion aufrufen:
 *
 * await db.$transaction(async (tx) => {
 *   const raum = await tx.raum.create({ data });
 *   await auditEintrag(tx, akteur, "anlegen", "Raum", raum.id, { name: raum.name });
 * });
 */
export async function auditEintrag(
  tx: Tx,
  akteur: Akteur,
  aktion: string,
  objektArt: string,
  objektId: string,
  details?: Prisma.InputJsonValue,
): Promise<void> {
  await tx.auditLog.create({ data: { nutzerId: akteur.nutzer.id, kanal: "WEB", aktion, objektArt, objektId, details } });
}

/** AuditLog-Eintrag eines Hintergrund-Jobs, ohne Person. Nur aus Jobs aufrufen. */
export async function systemEintrag(
  tx: Tx,
  aktion: string,
  objektArt: string,
  objektId: string,
  details?: Prisma.InputJsonValue,
): Promise<void> {
  await tx.auditLog.create({ data: { nutzerId: null, kanal: "SYSTEM", aktion, objektArt, objektId, details } });
}
