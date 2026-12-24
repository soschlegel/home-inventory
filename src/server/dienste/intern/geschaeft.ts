import type { Tx } from "@/server/db";

/** Setzt „Gibt es bei“ eines Gegenstands genau auf diese Geschäfte; ein gelöschtes meldet der Fremdschlüssel. */
export async function schreibeGeschaefte(tx: Tx, gegenstandId: string, geschaeftIds: string[]): Promise<void> {
  await tx.gegenstandGeschaeft.deleteMany({ where: { gegenstandId, geschaeftId: { notIn: geschaeftIds } } });
  await tx.gegenstandGeschaeft.createMany({ data: geschaeftIds.map((geschaeftId) => ({ gegenstandId, geschaeftId })), skipDuplicates: true });
}
