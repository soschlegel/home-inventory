import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { akteur, hatTestDatenbank, mitFrischerDatenbank } from "@/server/test-hilfe";
import { exemplarOrt, leseOrtAnzeigen } from "./intern/orte";
import { ladeOrte } from "./lagerorte";
import { erfasseGegenstand } from "./gegenstaende";
import { aendereRolle, entzieheZugang, gibFrei, listeZugaenge } from "./zugang";

describe.skipIf(!hatTestDatenbank)("Zugang", () => {
  mitFrischerDatenbank();
  const admin = akteur("ADMIN");
  beforeEach(() => vi.stubEnv("ADMIN_EMAILS", "fest@example.net"));
  afterEach(() => vi.unstubAllEnvs());

  it("Liste: feste Adressen und Freigaben mit Name, letzter Anmeldung und eigenem Zugang", async () => {
    const wann = new Date("2026-12-24T13:03:00Z");
    await db.user.create({ data: { email: "fest@example.net", name: "Fest", letzteAnmeldungAm: wann } });
    await gibFrei(admin, { email: " Neu@Example.net ", rolle: "VIEWER" });
    await gibFrei(admin, { email: admin.nutzer.email, rolle: "ADMIN" });
    // Steht zusätzlich in ADMIN_EMAILS: Die Liste zeigt sie einmal, als fest.
    await db.freigabe.create({ data: { email: "fest@example.net", rolle: "VIEWER", freigegebenVonId: "x" } });
    const liste = await listeZugaenge(admin);
    expect(liste.map((z) => [z.email, z.rolle, z.name, z.letzteAnmeldungAm, z.istSelbst, z.freigabe !== null])).toEqual([
      [admin.nutzer.email, "ADMIN", null, null, true, true],
      ["fest@example.net", "ADMIN", "Fest", wann, false, false],
      ["neu@example.net", "VIEWER", null, null, false, true],
    ]);
  });

  it("freigeben: ungültige, feste, doppelte und Test-Adressen am Feld abgelehnt", async () => {
    await gibFrei(admin, { email: "neu@example.net", rolle: "EDITOR" });
    for (const email of ["", "unsinn", "a@b", "FEST@example.net", "NEU@example.net", "test-admin@example.com", undefined]) {
      await expect(gibFrei(admin, { email, rolle: "EDITOR" }), String(email)).rejects.toMatchObject({ status: 400, feldFehler: { email: expect.any(String) } });
    }
    await expect(gibFrei(admin, { email: "x@example.net", rolle: "CHEF" })).rejects.toMatchObject({ feldFehler: { rolle: expect.any(String) } });
    expect(await db.freigabe.findMany({ select: { email: true, freigegebenVonId: true } })).toEqual([{ email: "neu@example.net", freigegebenVonId: admin.nutzer.id }]);
  });

  it("weder sich selbst noch feste Adressen ändern oder entziehen", async () => {
    const eigene = await gibFrei(admin, { email: admin.nutzer.email, rolle: "ADMIN" });
    const feste = await db.freigabe.create({ data: { email: "fest@example.net", rolle: "ADMIN", freigegebenVonId: "x" } });
    for (const { id } of [eigene, feste]) {
      await expect(aendereRolle(admin, id, 1, { rolle: "VIEWER" })).rejects.toMatchObject({ status: 422 });
      await expect(entzieheZugang(admin, id)).rejects.toMatchObject({ status: 422 });
    }
    expect(await db.freigabe.count({ where: { rolle: "ADMIN" } })).toBe(2);
  });

  it("entziehen: Sitzungen und Verknüpfungen weg, Gegenstände bei der Person bleiben und tragen ihren Namen", async () => {
    const { id } = await gibFrei(admin, { email: "anna@example.net", rolle: "EDITOR" });
    const anna = await db.user.create({
      data: {
        email: "anna@example.net",
        name: "Anna",
        sessions: { create: { sessionToken: "t", expires: new Date(Date.now() + 1e6) } },
        accounts: { create: { provider: "google", providerAccountId: "1", type: "oidc" } },
      },
    });
    await erfasseGegenstand(admin, { name: "Bohrer", einheitId: "einheit-stueck", menge: "1", ort: `person:${anna.id}` });
    expect((await listeZugaenge(admin)).find((z) => z.name === "Anna")?.beiPerson).toBe(1);
    await entzieheZugang(admin, id);
    expect([await db.freigabe.count(), await db.session.count(), await db.account.count(), await db.user.count()]).toEqual([0, 0, 0, 1]);
    const exemplar = await db.exemplar.findFirstOrThrow();
    expect((await leseOrtAnzeigen(db, [exemplar]))(exemplarOrt(exemplar)).pfad.at(-1)).toContain("Anna");
    expect((await ladeOrte(admin)).personen).toContainEqual({ id: anna.id, name: "Anna" });
    await expect(entzieheZugang(admin, id)).rejects.toMatchObject({ status: 404 });
  });

  it("alles steht im AuditLog", async () => {
    const { id } = await gibFrei(admin, { email: "neu@example.net", rolle: "VIEWER" });
    await aendereRolle(admin, id, 1, { rolle: "EDITOR" });
    await entzieheZugang(admin, id);
    const eintraege = await db.auditLog.findMany({ where: { objektId: id }, orderBy: { zeitpunkt: "asc" } });
    expect(eintraege.map((e) => [e.nutzerId, e.objektArt, e.aktion, e.details])).toEqual([
      [admin.nutzer.id, "Freigabe", "freigeben", { email: "neu@example.net", rolle: "VIEWER" }],
      [admin.nutzer.id, "Freigabe", "rolle-aendern", { email: "neu@example.net", vorher: "VIEWER", nachher: "EDITOR" }],
      [admin.nutzer.id, "Freigabe", "entziehen", { email: "neu@example.net", rolle: "EDITOR" }],
    ]);
  });
});
