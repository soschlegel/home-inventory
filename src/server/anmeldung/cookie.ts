// Sitzungs-Cookie dieser Anfrage (nur in Seiten, Server Actions und Routen verwenden).

import { cookies } from "next/headers";
import { appAdresse } from "@/lib/app-adresse";
import { istHttps, sitzungsCookieName } from "@/lib/sitzungs-cookie";

/** HttpOnly, SameSite=Lax, über HTTPS zusätzlich Secure. */
export async function setzeSitzungsCookie(sessionToken: string, expires: Date): Promise<void> {
  (await cookies()).set(sitzungsCookieName(appAdresse()), sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: istHttps(appAdresse()),
    expires,
  });
}

export async function loescheSitzungsCookie(): Promise<void> {
  (await cookies()).set(sitzungsCookieName(appAdresse()), "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: istHttps(appAdresse()),
    maxAge: 0,
  });
}

export async function leseSitzungsToken(): Promise<string | null> {
  return (await cookies()).get(sitzungsCookieName(appAdresse()))?.value ?? null;
}
