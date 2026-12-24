// Fotos und Dokumente: Grenzen, Arten und Anzeige; auch für den Browser.

export const MAX_DATEI = 25 * 1024 * 1024;
/** So viele Dateien nimmt die Oberfläche auf einmal; je Anfrage kommt immer nur eine. */
export const MAX_JE_VORGANG = 20;
export const MAX_JE_ORT = 50;

/** Lange Kante der Vorschaubilder in Pixeln */
export const VORSCHAU_KANTEN = [160, 480, 1280] as const;
export type VorschauKante = (typeof VORSCHAU_KANTEN)[number];

/** Für Dateifelder. HEIC fehlt mit Absicht: iPhones liefern dann selbst JPEG. */
export const BILD_TYPEN = "image/jpeg,image/png,image/webp";
export const DATEI_TYPEN = `${BILD_TYPEN},application/pdf`;

export const ANHANG_ARTEN = { FOTO: "Foto", ANLEITUNG: "Anleitung", RECHNUNG: "Rechnung", SONSTIGES: "Sonstiges" } as const;
export type AnhangArt = keyof typeof ANHANG_ARTEN;

export const ANHANG_ORT_ARTEN = ["gegenstand", "exemplar", "lagerort"] as const;
export interface AnhangOrt {
  art: (typeof ANHANG_ORT_ARTEN)[number];
  id: string;
}

/** Woran etwas hängt, als Text: „gegenstand:<id>“, „exemplar:<id>“ oder „lagerort:<id>“. */
export function anhangOrt(art: AnhangOrt["art"], id: string): string {
  return `${art}:${id}`;
}

export function leseAnhangOrt(schluessel: string): AnhangOrt | null {
  const trenner = schluessel.indexOf(":");
  const art = ANHANG_ORT_ARTEN.find((a) => a === schluessel.slice(0, trenner));
  const id = schluessel.slice(trenner + 1);
  return art && id ? { art, id } : null;
}

export interface AnhangAnzeige {
  id: string;
  version: number;
  art: AnhangArt;
  titel: string | null;
  dateiname: string;
  mimeTyp: string;
  /** Bytes */
  groesse: number;
  hauptfoto: boolean;
}

export const istBild = (mimeTyp: string) => mimeTyp.startsWith("image/");

export const anhangName = (a: Pick<AnhangAnzeige, "titel" | "dateiname">) => a.titel ?? a.dateiname;

export const dateiAdresse = (id: string) => `/api/attachments/${encodeURIComponent(id)}/file`;
export const vorschauAdresse = (id: string, kante: VorschauKante) => `/api/attachments/${encodeURIComponent(id)}/preview?size=${kante}`;

/** „850 KB“, „2,4 MB“ */
export function zeigeGroesse(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}\u00a0KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",").replace(",0", "")}\u00a0MB`;
}

export const zeigeAnzahl = (n: number) => (n === 1 ? "1 Anhang" : `${n} Anhänge`);
