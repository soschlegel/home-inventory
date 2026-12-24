// Rechte-Regeln (docs/entwurf.md, Abschnitt 3). Rein: keine Datenbank, kein Next. Hier und nur hier steht, wer was darf.

/** Alle Rollen, aufsteigend. */
export const ROLLEN = ["VIEWER", "EDITOR", "ADMIN"] as const;
export type Rolle = (typeof ROLLEN)[number];

export const ROLLEN_BEZEICHNUNG: Record<Rolle, string> = {
  VIEWER: "Betrachter",
  EDITOR: "Bearbeiter",
  ADMIN: "Administrator",
};

/** Wer handelt. Entsteht je Anfrage neu aus der Sitzung; nie über Anfragen hinweg aufheben. */
export interface Akteur {
  nutzer: { id: string; email: string; name: string | null; rolle: Rolle };
}

export function istRolle(wert: unknown): wert is Rolle {
  return typeof wert === "string" && (ROLLEN as readonly string[]).includes(wert);
}

/** true, wenn `rolle` mindestens `mindestens` ist. */
export function hatMindestens(rolle: Rolle, mindestens: Rolle): boolean {
  return ROLLEN.indexOf(rolle) >= ROLLEN.indexOf(mindestens);
}

/** Lesen ab VIEWER. */
export function darfLesen(akteur: Akteur): boolean {
  return hatMindestens(akteur.nutzer.rolle, "VIEWER");
}

/** Anlegen und Ändern ab EDITOR. */
export function darfSchreiben(akteur: Akteur): boolean {
  return hatMindestens(akteur.nutzer.rolle, "EDITOR");
}

/** Löschen und Verwaltung nur ADMIN. */
export function darfVerwalten(akteur: Akteur): boolean {
  return hatMindestens(akteur.nutzer.rolle, "ADMIN");
}
