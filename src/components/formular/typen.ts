import type { AuswahlOption } from "@/components/ui/auswahl";

export interface AktionsFehler {
  status: "fehler";
  meldung: string;
  feldFehler?: Record<string, string>;
}

/** Ergebnis einer Server Action für ein Formular. */
export type AktionsErgebnis = { status: "start" } | { status: "ok" } | AktionsFehler;

/** Ergebnis einer Server Action, die etwas zurückgibt. */
export type WertErgebnis<T> = { status: "ok"; wert: T } | AktionsFehler;

export type Aktion = (vorher: AktionsErgebnis, daten: FormData) => Promise<AktionsErgebnis>;

/** Beschreibung eines Formularfelds (von Server- an Client-Komponenten übergebbar). */
export interface FeldDefinition {
  name: string;
  beschriftung: string;
  typ?: "text" | "email" | "textbereich" | "zahl" | "euro" | "datum" | "auswahl" | "gruppe" | "geschaefte" | "symbol" | "farbe";
  pflicht?: boolean;
  hinweis?: string;
  platzhalter?: string;
  optionen?: AuswahlOption[];
  /** Eintrag ohne Wert am Anfang einer Auswahl */
  leer?: string;
  /** über die ganze Breite */
  breit?: boolean;
}
