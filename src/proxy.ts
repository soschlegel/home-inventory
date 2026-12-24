import { NextResponse, type NextRequest } from "next/server";
import { appAdresse } from "@/lib/app-adresse";
import { brauchtAnmeldung, erzeugeNonce, istApi, seitenRichtlinie, sicherheitsKopfzeilen } from "@/lib/kopfzeilen";
import { anmeldeAdresse, PFAD_KOPF } from "@/lib/rueckweg";
import { istHttps, sitzungsCookieName } from "@/lib/sitzungs-cookie";

// Läuft für alle Anfragen außer den fertigen Build-Dateien und dem Hochladen: Next.js puffert den Körper jeder Anfrage, die hier
// durchgeht, bevor die Route sie sieht, und schneidet ihn bei 10 MB ab. /api/internal/attachments prüft darum alles selbst.
//
// 1. Vorprüfung der Anmeldung: Ohne Sitzungs-Cookie geht es zur Anmeldung (API: 401). Ob das Cookie gilt, prüfen danach die
//    Seiten (akteurFuerSeite) und Server Actions (verlangeAkteur) in der Datenbank.
// 2. Sicherheits-Kopfzeilen für alle Antworten; Seiten zusätzlich die Content-Security-Policy mit Nonce je Anfrage. Sie steht
//    auch auf der Anfrage: Next.js hängt die Nonce an seine Skripte, das Wurzel-Layout liest sie aus x-nonce.
// 3. Gibt den Seiten ihre eigene Adresse mit, damit eine abgelaufene Sitzung dorthin zurückführt.
export function proxy(anfrage: NextRequest) {
  const pfad = anfrage.nextUrl.pathname;
  const adresse = appAdresse();
  const https = istHttps(adresse);
  const suche = new URLSearchParams(anfrage.nextUrl.searchParams);
  suche.delete("_rsc");
  const ziel = `${pfad}${suche.size > 0 ? `?${suche}` : ""}`;
  const kopf = new Headers(anfrage.headers);
  // Nichts davon vom Client übernehmen.
  kopf.delete("content-security-policy");
  kopf.delete("x-nonce");
  kopf.set(PFAD_KOPF, ziel);

  let richtlinie: string | null = null;
  if (!istApi(pfad)) {
    const nonce = erzeugeNonce();
    richtlinie = seitenRichtlinie({ nonce, dev: process.env.NODE_ENV === "development", https });
    kopf.set("content-security-policy", richtlinie);
    kopf.set("x-nonce", nonce);
  }

  let antwort: NextResponse;
  if (!brauchtAnmeldung(pfad) || anfrage.cookies.has(sitzungsCookieName(adresse))) {
    antwort = NextResponse.next({ request: { headers: kopf } });
  } else if (istApi(pfad)) {
    antwort = NextResponse.json({ fehler: "Nicht angemeldet." }, { status: 401 });
  } else {
    // Im Betrieb auf die eingetragene Adresse: Nur dorthin kommt der Anbieter zurück, und nur dort gilt das Cookie.
    const basis = process.env.NODE_ENV === "production" ? (adresse ?? anfrage.url) : anfrage.url;
    antwort = NextResponse.redirect(new URL(anmeldeAdresse(ziel), basis));
  }
  for (const [name, wert] of Object.entries(sicherheitsKopfzeilen({ https }))) antwort.headers.set(name, wert);
  if (richtlinie) antwort.headers.set("Content-Security-Policy", richtlinie);
  return antwort;
}

export const config = {
  matcher: ["/((?!_next/static/|_next/image|api/internal/attachments$).*)"],
};
