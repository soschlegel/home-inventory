import { VerbotenFehler } from "@/server/access/fehler";
import type { Rolle } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { istTestAnmeldungAktiv } from "@/server/umgebung";
import { erstelleSitzung } from "./sitzung";
import { TEST_PERSONEN } from "./test-personen";

/** Meldet die Testperson einer Rolle an und legt sie bei Bedarf an. Nur wenn der Schalter es erlaubt (`test-schalter.ts`). */
export async function erstelleTestSitzung(rolle: Rolle): Promise<{ sessionToken: string; expires: Date }> {
  if (!istTestAnmeldungAktiv()) throw new VerbotenFehler("Die Test-Anmeldung ist hier nicht verfügbar.");
  const { email, name } = TEST_PERSONEN[rolle];
  return db.$transaction(async (tx) => {
    const nutzer = await tx.user.upsert({ where: { email }, create: { email, name, rolle }, update: { rolle } });
    const sitzung = await erstelleSitzung(tx, nutzer.id);
    await auditEintrag(tx, { nutzer }, "test-anmeldung", "User", nutzer.id);
    return sitzung;
  });
}
