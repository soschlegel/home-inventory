// Namen der Cookies. Rein, weil src/proxy.ts ihn ebenso braucht wie der Server. Eigener Name je App: Cookies gelten
// für alle Ports eines Rechners, sonst meldete eine zweite lokale App diese hier ab.

/** Öffentliche Adresse (AUTH_URL) ist https? */
export function istHttps(url: string | undefined): boolean {
  return typeof url === "string" && /^https:\/\//i.test(url.trim());
}

export function cookieName(adresse: string | undefined, name: string): string {
  return `${istHttps(adresse) ? "__Secure-" : ""}inventar.${name}`;
}

export function sitzungsCookieName(adresse: string | undefined): string {
  return cookieName(adresse, "sitzung");
}
