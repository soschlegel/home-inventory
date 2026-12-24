// Wer sich anmelden darf (Einstellungen › Zugang). Nur Administratoren. Adressen aus ADMIN_EMAILS sind hier nur zu sehen.

import { z } from "zod";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeVerwalten } from "@/server/access/pruefen";
import { ROLLEN, type Akteur, type Rolle } from "@/server/access/regeln";
import { leseAdresse, normalisiereAdresse } from "@/server/anmeldung/adresse";
import { istTestPerson } from "@/server/anmeldung/test-personen";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { adminAdressen } from "@/server/umgebung";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const FEHLT = "Diese Adresse ist nicht mehr freigegeben.";
const rolle = z.enum(ROLLEN, { error: "Bitte eine Rolle wählen." });
const NEU = z.object({
  email: z.string({ error: "Bitte eine E-Mail-Adresse angeben." }).transform((text, ctx) => {
    const adresse = leseAdresse(text);
    if (!adresse) ctx.addIssue({ code: "custom", message: "Bitte eine gültige E-Mail-Adresse angeben." });
    return adresse ?? z.NEVER;
  }),
  rolle,
});
const AENDERN = z.object({ rolle });

export interface Zugang {
  email: string;
  rolle: Rolle;
  name: string | null;
  letzteAnmeldungAm: Date | null;
  istSelbst: boolean;
  /** Exemplare, deren Ort diese Person ist */
  beiPerson: number;
  /** null: steht in ADMIN_EMAILS und ist nur dort änderbar */
  freigabe: { id: string; version: number } | null;
}

/** Alle zugelassenen Adressen, Administratoren zuerst. */
export async function listeZugaenge(akteur: Akteur): Promise<Zugang[]> {
  verlangeVerwalten(akteur);
  const admins = adminAdressen();
  const freigaben = await db.freigabe.findMany({ where: { email: { notIn: admins } } });
  const alle = [...admins.map((email) => ({ email, rolle: "ADMIN" as const, freigabe: null })), ...freigaben.map(({ email, rolle, id, version }) => ({ email, rolle, freigabe: { id, version } }))];
  const nutzer = await db.user.findMany({
    where: { email: { in: alle.map((z) => z.email) } },
    select: { email: true, name: true, letzteAnmeldungAm: true, _count: { select: { exemplare: { where: { ausgebuchtAm: null } } } } },
  });
  const rang = (r: Rolle) => -ROLLEN.indexOf(r);
  return alle
    .map((z) => {
      const n = nutzer.find((p) => p.email === z.email);
      return { ...z, name: n?.name ?? null, letzteAnmeldungAm: n?.letzteAnmeldungAm ?? null, istSelbst: z.email === akteur.nutzer.email, beiPerson: n?._count.exemplare ?? 0 };
    })
    .sort((a, b) => rang(a.rolle) - rang(b.rolle) || a.email.localeCompare(b.email, "de"));
}

export async function gibFrei(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeVerwalten(akteur);
  const daten = pruefe(NEU, eingabe);
  if (adminAdressen().includes(daten.email)) throw new EingabeFehler({ email: "Diese Adresse ist auf dem Server schon als Administrator eingetragen." });
  if (istTestPerson(daten.email)) throw new EingabeFehler({ email: "Diese Adresse gehört zur Test-Anmeldung." });
  try {
    return await db.$transaction(async (tx) => {
      const { id } = await tx.freigabe.create({ data: { ...daten, freigegebenVonId: akteur.nutzer.id } });
      await auditEintrag(tx, akteur, "freigeben", "Freigabe", id, daten);
      return { id };
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ email: "Diese Adresse ist schon freigegeben." });
    throw fehler;
  }
}

/** Liest eine Freigabe zum Ändern. Die eigene ist tabu, damit sich niemand aussperrt. */
async function leseFremde(akteur: Akteur, id: string) {
  const freigabe = await db.freigabe.findUnique({ where: { id: String(id) } });
  if (!freigabe) throw new NichtGefundenFehler(FEHLT);
  if (adminAdressen().includes(freigabe.email)) throw new RegelFehler("Diese Adresse steht in ADMIN_EMAILS und lässt sich nur auf dem Server ändern.");
  if (freigabe.email === normalisiereAdresse(akteur.nutzer.email)) throw new RegelFehler("Der eigene Zugang lässt sich hier nicht ändern.");
  return freigabe;
}

/** Gilt ab der nächsten Anfrage der Person. */
export async function aendereRolle(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeVerwalten(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(AENDERN, eingabe);
  const { email, rolle: vorher } = await leseFremde(akteur, id);
  await db.$transaction(async (tx) => {
    const { count } = await tx.freigabe.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.freigabe.findUnique({ where: { id } }), FEHLT);
    await auditEintrag(tx, akteur, "rolle-aendern", "Freigabe", id, { email, vorher, nachher: daten.rolle });
  });
}

/**
 * Entzieht den Zugang und beendet alle Sitzungen. Die Person bleibt, damit Gegenstände bei ihr benannt bleiben; die Verknüpfungen zu ihren
 * Konten verschwinden, damit nach einer neuen Freigabe auch ein neues Konto mit dieser Adresse geht.
 */
export async function entzieheZugang(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  const { email, rolle: vorher } = await leseFremde(akteur, id);
  await db.$transaction(async (tx) => {
    const { count } = await tx.freigabe.deleteMany({ where: { id } });
    if (count === 0) throw new NichtGefundenFehler(FEHLT);
    await tx.session.deleteMany({ where: { user: { email } } });
    await tx.account.deleteMany({ where: { user: { email } } });
    await auditEintrag(tx, akteur, "entziehen", "Freigabe", id, { email, rolle: vorher });
  });
}
