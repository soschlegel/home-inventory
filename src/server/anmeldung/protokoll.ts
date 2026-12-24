const KENNUNG = /^[\w.-]{1,60}$/;

/**
 * Schreibt einen Anmeldefehler ins Protokoll, nur mit Fehlerart und Kennungen: Auth.js hängt sonst die Angaben aus dem Token an, also
 * Adresse und Namen.
 */
export function protokolliereFehler(fehler: Error): void {
  const teile: string[] = [];
  const sammle = (f: unknown, tiefe: number) => {
    if (typeof f !== "object" || f === null || tiefe > 3) return;
    const { type, name, code, error, cause } = f as Record<string, unknown>;
    // Ohne Kennung bleibt nur der Name; der ist im Build oft gekürzt.
    for (const teil of [type ?? (code ? undefined : name), code, error]) if (typeof teil === "string" && KENNUNG.test(teil) && !teile.includes(teil)) teile.push(teil);
    // Auth.js legt den Auslöser unter `cause.err` ab, andere Fehler direkt unter `cause`.
    sammle((cause as { err?: unknown } | undefined)?.err ?? cause, tiefe + 1);
  };
  sammle(fehler, 0);
  console.error(`Anmeldung gescheitert: ${teile.join(" › ") || "unbekannter Fehler"}`);
}
