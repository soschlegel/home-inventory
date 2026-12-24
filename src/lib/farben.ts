// Feste Farbpalette für Lagerort-Arten und Schlagworte: Gespeichert wird der Name, die Werte für Hell und Dunkel stehen als
// --farbe-<name> und --farbe-<name>-weich in src/app/globals.css (Kontrast geprüft in src/app/kontrast.test.ts).

export const FARBEN = [
  { name: "grau", titel: "Grau" },
  { name: "rot", titel: "Rot" },
  { name: "orange", titel: "Orange" },
  { name: "gelb", titel: "Gelb" },
  { name: "gruen", titel: "Grün" },
  { name: "tuerkis", titel: "Türkis" },
  { name: "blau", titel: "Blau" },
  { name: "violett", titel: "Violett" },
  { name: "rosa", titel: "Rosa" },
  { name: "braun", titel: "Braun" },
] as const;

export type FarbName = (typeof FARBEN)[number]["name"];

export function istFarbName(wert: unknown): wert is FarbName {
  return FARBEN.some((f) => f.name === wert);
}
