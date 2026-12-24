// Prüft eine Anmeldung über einen Anbieter, bevor Auth.js irgendetwas anlegt oder verknüpft.

import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { istDoppelt } from "@/server/dienste/gemeinsam";
import { bestaetigteAdresse } from "./adresse";
import { zulassungFuer } from "./zulassung";

/** Steht so in der Adresse der Anmeldeseite (`/login?error=…`). */
export type Ablehnung = "not-verified" | "not-allowed" | "address-taken" | "other-account";

/**
 * Entscheidet über die Anmeldung mit dem Konto `kennung` bei `anbieter`; null heißt zugelassen. Maßgeblich ist die Adresse, die der
 * Anbieter jetzt meldet. Hat sie sich geändert, zieht die Person mit ihr um, aber nie auf die Adresse einer anderen Person.
 *
 * Ohne bekanntes Konto verknüpft Auth.js danach über die gleiche Adresse. Das ist für einen zweiten Anbieter gedacht; ein zweites Konto
 * beim selben Anbieter gilt als jemand anderes.
 */
export async function pruefeAnmeldung(
  anbieter: string,
  kennung: string,
  profil: { email?: unknown; email_verified?: unknown },
): Promise<Ablehnung | null> {
  const adresse = bestaetigteAdresse(profil);
  if (!adresse) return "not-verified";
  const konto = await db.account.findUnique({ where: { provider_providerAccountId: { provider: anbieter, providerAccountId: kennung } }, include: { user: true } });
  const umgezogen = konto && konto.user.email !== adresse;

  if (!(await zulassungFuer(adresse))) {
    // Die bisherige Adresse gehört der Person nicht mehr: Auch ihre offenen Sitzungen enden.
    if (umgezogen) await db.session.deleteMany({ where: { userId: konto.userId } });
    return "not-allowed";
  }
  if (umgezogen) {
    try {
      await db.$transaction(async (tx) => {
        await tx.user.update({ where: { id: konto.userId }, data: { email: adresse } });
        await auditEintrag(tx, { nutzer: konto.user }, "adresse-aendern", "User", konto.userId, { vorher: konto.user.email, nachher: adresse });
      });
    } catch (fehler) {
      if (istDoppelt(fehler)) return "address-taken";
      throw fehler;
    }
  }
  if (!konto && (await db.account.count({ where: { provider: anbieter, user: { email: adresse } } })) > 0) return "other-account";
  return null;
}
