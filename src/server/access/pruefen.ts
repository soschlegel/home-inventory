import { VerbotenFehler } from "./fehler";
import { darfLesen, darfSchreiben, darfVerwalten, type Akteur } from "./regeln";

// Erste Zeile jeder Dienstfunktion: wirft VerbotenFehler (403), wenn das Recht fehlt.

export function verlangeLesen(akteur: Akteur): void {
  if (!darfLesen(akteur)) throw new VerbotenFehler();
}

export function verlangeSchreiben(akteur: Akteur): void {
  if (!darfSchreiben(akteur)) throw new VerbotenFehler("Ändern ist erst ab der Rolle Bearbeiter erlaubt.");
}

export function verlangeVerwalten(akteur: Akteur): void {
  if (!darfVerwalten(akteur)) throw new VerbotenFehler("Das dürfen nur Administratoren.");
}
