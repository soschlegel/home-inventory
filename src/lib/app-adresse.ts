/**
 * Öffentliche Adresse der App aus AUTH_URL, die auch Auth.js liest. Ohne Next und Datenbank, weil src/proxy.ts sie ebenso braucht.
 * Der frühere Name APP_URL gilt nur noch in der Entwicklung.
 */
export function appAdresse(): string | undefined {
  return process.env.AUTH_URL?.trim() || (process.env.NODE_ENV === "production" ? undefined : process.env.APP_URL?.trim()) || undefined;
}
