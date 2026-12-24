import type { Rolle } from "@/server/access/regeln";
import { db } from "@/server/db";
import { adminAdressen } from "@/server/umgebung";
import { istTestPerson } from "./test-personen";

/**
 * Aktuelle Rolle einer normalisierten Adresse, null ohne Zulassung. ADMIN_EMAILS geht vor. Einzige Stelle, die das entscheidet:
 * bei der Anmeldung und bei jeder Anfrage. Test-Personen kommen nur über die Test-Anmeldung hinein.
 */
export async function zulassungFuer(adresse: string): Promise<Rolle | null> {
  if (istTestPerson(adresse)) return null;
  if (adminAdressen().includes(adresse)) return "ADMIN";
  return (await db.freigabe.findUnique({ where: { email: adresse }, select: { rolle: true } }))?.rolle ?? null;
}
