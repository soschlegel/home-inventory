import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { hatTestDatenbank, mitFrischerDatenbank } from "@/server/test-hilfe";
import { beendeSitzung, erstelleSitzung, sitzungsStandFuerToken } from "./sitzung";
import { erstelleTestSitzung } from "./test-anmeldung";

describe.skipIf(!hatTestDatenbank)("Sitzung", () => {
  mitFrischerDatenbank();
  beforeEach(() => vi.stubEnv("ADMIN_EMAILS", "a@example.com"));
  afterEach(() => vi.unstubAllEnvs());

  it("Test-Anmeldung: gültige Sitzung mit der gewählten Rolle, Zeitpunkt und AuditLog-Eintrag", async () => {
    for (const rolle of ["ADMIN", "EDITOR", "VIEWER"] as const) {
      const { sessionToken } = await erstelleTestSitzung(rolle);
      const stand = await sitzungsStandFuerToken(sessionToken);
      expect(stand).toMatchObject({ stand: "ok", akteur: { nutzer: { rolle } } });
    }
    expect(await db.user.count({ where: { letzteAnmeldungAm: { not: null } } })).toBe(3);
    expect(await db.auditLog.count({ where: { aktion: "test-anmeldung", kanal: "WEB" } })).toBe(3);
  });

  it("zweite Anmeldung nutzt dieselbe Person", async () => {
    await erstelleTestSitzung("ADMIN");
    await erstelleTestSitzung("ADMIN");
    expect(await db.user.count()).toBe(1);
    expect(await db.session.count()).toBe(2);
  });

  it("unbekanntes, leeres und fehlendes Token: keine Sitzung", async () => {
    for (const token of ["gibt-es-nicht", "", null, undefined]) expect(await sitzungsStandFuerToken(token)).toEqual({ stand: "keine" });
  });

  it("abgelaufen genau ab dem Ablaufzeitpunkt", async () => {
    const nutzer = await db.user.create({ data: { email: "a@example.com" } });
    const { sessionToken, expires } = await db.$transaction((tx) => erstelleSitzung(tx, nutzer.id));
    expect((await sitzungsStandFuerToken(sessionToken, new Date(expires.getTime() - 1))).stand).toBe("ok");
    expect(await sitzungsStandFuerToken(sessionToken, expires)).toEqual({ stand: "abgelaufen" });
  });

  it("an der Person gespeicherte Rolle zählt nur für Test-Personen; ohne Zulassung enden alle Sitzungen", async () => {
    const nutzer = await db.user.create({ data: { email: "b@example.com", rolle: "ADMIN" } });
    const [eine] = [await db.$transaction((tx) => erstelleSitzung(tx, nutzer.id)), await db.$transaction((tx) => erstelleSitzung(tx, nutzer.id))];
    await db.freigabe.create({ data: { email: "b@example.com", rolle: "VIEWER", freigegebenVonId: "x" } });
    expect(await sitzungsStandFuerToken(eine.sessionToken)).toMatchObject({ akteur: { nutzer: { rolle: "VIEWER" } } });
    await db.freigabe.deleteMany();
    expect(await sitzungsStandFuerToken(eine.sessionToken)).toEqual({ stand: "entzogen" });
    expect(await db.session.count()).toBe(0);
  });

  it("Test-Person: eine geänderte Rolle gilt sofort, eine beendete Sitzung nicht mehr", async () => {
    const { sessionToken } = await erstelleTestSitzung("ADMIN");
    await db.user.updateMany({ data: { rolle: "VIEWER" } });
    expect(await sitzungsStandFuerToken(sessionToken)).toMatchObject({ akteur: { nutzer: { rolle: "VIEWER" } } });
    await beendeSitzung(sessionToken);
    expect(await sitzungsStandFuerToken(sessionToken)).toEqual({ stand: "keine" });
  });

  it("production: keine Anmeldung, und auch vorhandene Sitzungen gelten nicht", async () => {
    const { sessionToken } = await erstelleTestSitzung("ADMIN");
    vi.stubEnv("NODE_ENV", "production");
    await expect(erstelleTestSitzung("ADMIN")).rejects.toThrow(VerbotenFehler);
    expect(await sitzungsStandFuerToken(sessionToken)).toEqual({ stand: "keine" });
    vi.stubEnv("ADMIN_EMAILS", "test-admin@example.com");
    await db.freigabe.create({ data: { email: "test-admin@example.com", rolle: "ADMIN", freigegebenVonId: "x" } });
    expect(await sitzungsStandFuerToken(sessionToken)).toEqual({ stand: "keine" });
    expect(await db.session.count()).toBe(1);
  });
});
