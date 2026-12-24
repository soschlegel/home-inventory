// Fehlerklassen für Zugriffs- und Fachfälle. Dienste werfen sie; Server Actions setzen sie über `src/server/aktion.ts`
// in Meldungen um, Routen über `antwort.ts` in JSON.

export class ZugriffsFehler extends Error {
  constructor(
    message: string,
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 422,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** 400: ungültige Eingabe, mit Meldungen je Feld (Schlüssel = Feldname). */
export class EingabeFehler extends ZugriffsFehler {
  constructor(
    readonly feldFehler: Record<string, string>,
    message = "Bitte die markierten Felder prüfen.",
  ) {
    super(message, 400);
  }
}

/** 401: nicht angemeldet. */
export class NichtAngemeldetFehler extends ZugriffsFehler {
  constructor(message = "Nicht angemeldet.") {
    super(message, 401);
  }
}

/** 403: angemeldet, aber zu wenig Recht. */
export class VerbotenFehler extends ZugriffsFehler {
  constructor(message = "Dafür fehlt die Berechtigung.") {
    super(message, 403);
  }
}

/** 404: Eintrag unbekannt. */
export class NichtGefundenFehler extends ZugriffsFehler {
  constructor(message = "Nicht gefunden.") {
    super(message, 404);
  }
}

/** 409: Die Basisversion passt nicht zur gespeicherten Version – jemand hat inzwischen geändert. */
export class KonfliktFehler extends ZugriffsFehler {
  constructor(message = "Wurde inzwischen geändert. Bitte neu laden und die Änderung wiederholen.") {
    super(message, 409);
  }
}

/** 422: Eingabe an sich gültig, verstößt aber gegen eine Fachregel (z. B. Löschsperre). */
export class RegelFehler extends ZugriffsFehler {
  constructor(message: string) {
    super(message, 422);
  }
}

/** 413: Datei über der erlaubten Größe. */
export class ZuGrossFehler extends ZugriffsFehler {
  constructor(message: string) {
    super(message, 413);
  }
}
