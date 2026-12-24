// Job-Arten (Typ → Funktion). Neue Arten liegen unter `arten/` und werden in `arten/index.ts` angemeldet.

export interface AbgeholterJob {
  id: string;
  typ: string;
  nutzlast: unknown;
  versuche: number;
}

export interface JobArt {
  /** Führt den Job aus. Wirft bei Fehlern; `EndgueltigerFehler` beendet ohne weitere Versuche. */
  ausfuehren(job: AbgeholterJob): Promise<void>;
  /** Läuft, wenn der Job endgültig gescheitert ist (z. B. Status am Objekt setzen). */
  endgueltigGescheitert?(job: AbgeholterJob, meldung: string): Promise<void>;
}

/** Fehler, bei dem eine Wiederholung nichts bringt (z. B. Datei fehlt). */
export class EndgueltigerFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EndgueltigerFehler";
  }
}

const arten = new Map<string, JobArt>();

export function registriereJobArt(typ: string, art: JobArt): void {
  arten.set(typ, art);
}

export function jobArt(typ: string): JobArt | undefined {
  return arten.get(typ);
}
