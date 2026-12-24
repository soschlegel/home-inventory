// Sicherheits-Kopfzeilen und Zugangsregeln für src/proxy.ts. Rein (kein next/*, keine Datenbank) und damit testbar.
//
// Lockerungen der Seiten-Richtlinie und ihr Grund:
// - script-src 'strict-dynamic' mit Nonce, kein 'unsafe-inline': Next.js lädt seine Teile über Skripte mit Nonce nach. Nur im
//   Entwicklungsserver 'unsafe-eval' (React und Turbopack brauchen eval für Fehlerhilfen und Aktualisierung).
// - style-src 'unsafe-inline': React schreibt style-Attribute, next/font setzt <style>-Elemente. Stile führen keinen Code
//   aus. Keine Nonce in style-src – sie würde 'unsafe-inline' dort wirkungslos machen.
// - img-src blob:: Vorschau gewählter Fotos, bevor sie hochgeladen sind.
// - connect-src im Entwicklungsserver ws:/wss: für die Aktualisierung (ältere Safari-Versionen zählen ws nicht zu 'self').

/** Geräte-APIs: Die App braucht bisher keine. */
export const PERMISSIONS_POLICY =
  "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), display-capture=()";

/** Zufällige Nonce (128 Bit, base64) über Web-Crypto. */
export function erzeugeNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/** Content-Security-Policy der Seiten. `dev`: Entwicklungsserver; `https`: öffentliche Adresse ist https. */
export function seitenRichtlinie({ nonce, dev = false, https = false }: { nonce: string; dev?: boolean; https?: boolean }): string {
  if (!/^[A-Za-z0-9+/=]{16,}$/.test(nonce)) throw new Error("Ungültige Nonce.");
  const teile = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob:",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (https && !dev) teile.push("upgrade-insecure-requests");
  return teile.join("; ");
}

/**
 * Content-Security-Policy einer ausgelieferten Datei. Bilder liegen in einer Sandbox und laden nichts nach. PDFs ohne Sandbox und
 * ohne `default-src`: Der Betrachter mancher Browser zeigt sonst nichts an, und Skripte einer PDF laufen nie mit Rechten der App.
 */
export function dateiRichtlinie(mimeTyp: string): string {
  const immer = "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  return mimeTyp === "application/pdf" ? immer : `default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; ${immer}; sandbox`;
}

/**
 * Feste Kopfzeilen für alle Antworten. HSTS nur bei https, sonst sperrte sich eine reine http-Installation im LAN aus; ohne
 * includeSubDomains, damit andere Dienste derselben Domain unberührt bleiben.
 */
export function sicherheitsKopfzeilen({ https }: { https: boolean }): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": PERMISSIONS_POLICY,
    "X-Frame-Options": "DENY",
    "X-Robots-Tag": "noindex, nofollow",
    "Cross-Origin-Opener-Policy": "same-origin",
    ...(https ? { "Strict-Transport-Security": "max-age=31536000" } : {}),
  };
}

/** Alles, was ohne Sitzung erreichbar ist: genau diese Pfade und die Bausteine von Next.js. */
const OFFENE_PFADE = ["/login", "/api/auth/callback/google", "/api/auth/callback/oidc", "/api/health", "/icon.svg"];

export function brauchtAnmeldung(pfad: string): boolean {
  return !OFFENE_PFADE.includes(pfad) && !pfad.startsWith("/_next/");
}

/** API-Route: antwortet ohne Sitzung mit 401 statt einer Weiterleitung und bekommt keine Seiten-Richtlinie. */
export function istApi(pfad: string): boolean {
  return pfad === "/api" || pfad.startsWith("/api/");
}
