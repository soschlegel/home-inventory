// Anmeldung über Auth.js. Es erledigt nur den Weg zum Anbieter und zurück; Sitzungen prüft allein src/server/anmeldung/sitzung.ts.

import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth from "next-auth";
import type { Adapter } from "next-auth/adapters";
import { appAdresse } from "@/lib/app-adresse";
import { sicheresZiel } from "@/lib/rueckweg";
import { cookieName, istHttps, sitzungsCookieName } from "@/lib/sitzungs-cookie";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefeAnmeldung } from "./anmeldung/abgleich";
import { anbieterFuerAuth, kontoAnbieter } from "./anmeldung/anbieter";
import { protokolliereFehler } from "./anmeldung/protokoll";
import { beendeSitzung, erstelleSitzung } from "./anmeldung/sitzung";

function adapter(): Adapter {
  const basis = PrismaAdapter(db);
  return {
    ...basis,
    getUserByAccount: ({ provider, providerAccountId }) => basis.getUserByAccount!({ provider: kontoAnbieter(provider), providerAccountId }),
    async linkAccount({ provider, providerAccountId, type, userId }) {
      await db.account.create({ data: { provider: kontoAnbieter(provider), providerAccountId, type, userId } });
    },
    /**
     * Auth.js fragt nur während einer Anmeldung nach der Sitzung, die der Browser noch hat. Bliebe sie bestehen, verknüpfte es das neue
     * Konto mit der Person dieser Sitzung – am gemeinsamen Tablet also mit der falschen.
     */
    async getSessionAndUser(sessionToken) {
      await beendeSitzung(sessionToken);
      return null;
    },
    createSession: ({ userId }) =>
      db.$transaction(async (tx) => {
        const sitzung = await erstelleSitzung(tx, userId);
        await auditEintrag(tx, { nutzer: await tx.user.findUniqueOrThrow({ where: { id: userId } }) }, "anmelden", "User", userId);
        return { ...sitzung, userId };
      }),
  };
}

// Als Funktion, damit Umgebung und Anbieter erst zur Laufzeit zählen, nicht beim Build.
export const { handlers, signIn } = NextAuth(() => {
  const adresse = appAdresse();
  const secure = istHttps(adresse);
  const cookie = (name: string) => ({ name, options: { httpOnly: true, sameSite: "lax" as const, path: "/", secure } });
  return {
    adapter: adapter(),
    session: { strategy: "database" },
    providers: anbieterFuerAuth(),
    pages: { signIn: "/login", error: "/login" },
    useSecureCookies: secure,
    cookies: {
      sessionToken: cookie(sitzungsCookieName(adresse)),
      callbackUrl: cookie(cookieName(adresse, "ziel")),
      csrfToken: cookie(cookieName(adresse, "csrf")),
      pkceCodeVerifier: cookie(cookieName(adresse, "pkce")),
      state: cookie(cookieName(adresse, "state")),
      nonce: cookie(cookieName(adresse, "nonce")),
    },
    callbacks: {
      async signIn({ account, profile }) {
        if (account?.type !== "oidc" || !profile) return false;
        const ablehnung = await pruefeAnmeldung(kontoAnbieter(account.provider), account.providerAccountId, profile);
        return ablehnung ? `/login?error=${ablehnung}` : true;
      },
      redirect: ({ url, baseUrl }) => baseUrl + sicheresZiel(url.startsWith(`${baseUrl}/`) ? url.slice(baseUrl.length) : url),
    },
    logger: { error: protokolliereFehler, warn: () => {}, debug: () => {} },
  };
});
