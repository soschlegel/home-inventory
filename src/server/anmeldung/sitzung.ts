// Sitzungen in der Datenbank: anlegen, prüfen, beenden. Ohne Next-Abhängigkeiten.

import { randomBytes } from "node:crypto";
import type { Akteur } from "@/server/access/regeln";
import { db, type Tx } from "@/server/db";
import { istTestAnmeldungAktiv } from "@/server/umgebung";
import { istTestPerson } from "./test-personen";
import { zulassungFuer } from "./zulassung";

const DAUER_MS = 30 * 24 * 60 * 60 * 1000;

/** Legt eine Sitzung an und merkt den Zeitpunkt der Anmeldung. */
export async function erstelleSitzung(tx: Tx, userId: string, jetzt = new Date()): Promise<{ sessionToken: string; expires: Date }> {
  const sessionToken = randomBytes(32).toString("hex");
  const expires = new Date(jetzt.getTime() + DAUER_MS);
  await tx.session.create({ data: { sessionToken, userId, expires } });
  await tx.user.update({ where: { id: userId }, data: { letzteAnmeldungAm: jetzt } });
  return { sessionToken, expires };
}

export async function beendeSitzung(sessionToken: string): Promise<void> {
  await db.session.deleteMany({ where: { sessionToken } });
}

export type SitzungsStand = { stand: "keine" } | { stand: "abgelaufen" } | { stand: "entzogen" } | { stand: "ok"; akteur: Akteur };

/**
 * Stand zu einem Sitzungs-Token. Zulassung und Rolle gelten je Anfrage neu; fehlt die Zulassung, enden alle Sitzungen der Person. Für
 * Test-Personen gilt die Rolle an der Person, aber nur, wo die Test-Anmeldung erlaubt ist.
 */
export async function sitzungsStandFuerToken(sessionToken: string | null | undefined, jetzt = new Date()): Promise<SitzungsStand> {
  if (!sessionToken) return { stand: "keine" };
  const sitzung = await db.session.findUnique({
    where: { sessionToken },
    select: { expires: true, user: { select: { id: true, email: true, name: true, rolle: true } } },
  });
  if (!sitzung) return { stand: "keine" };
  if (sitzung.expires.getTime() <= jetzt.getTime()) return { stand: "abgelaufen" };
  const { user } = sitzung;
  if (istTestPerson(user.email)) return istTestAnmeldungAktiv() ? { stand: "ok", akteur: { nutzer: user } } : { stand: "keine" };
  const rolle = await zulassungFuer(user.email);
  if (!rolle) {
    await db.session.deleteMany({ where: { userId: user.id } });
    return { stand: "entzogen" };
  }
  return { stand: "ok", akteur: { nutzer: { ...user, rolle } } };
}
