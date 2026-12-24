// Erkennt Dateien am Inhalt. Endung und gemeldeter Typ zählen nicht; die Endung wird dem Inhalt angepasst.

import { RegelFehler } from "@/server/access/fehler";

const ENDUNGEN = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "application/pdf": ["pdf"],
} as const;
export type DateiTyp = keyof typeof ENDUNGEN;

const HEIC_MARKEN = ["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1"];

/** Typ des Inhalts; wirft mit verständlicher Meldung, wenn er nicht angenommen wird. */
export function erkenneTyp(inhalt: Uint8Array): DateiTyp {
  const text = Buffer.from(inhalt.buffer, inhalt.byteOffset, Math.min(inhalt.length, 1024)).toString("latin1");
  if (text.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (text.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP") return "image/webp";
  // Vor der Kennung dürfen laut Norm bis zu 1024 Bytes stehen, etwa eine Byte-Reihenfolge-Marke.
  if (text.includes("%PDF-")) return "application/pdf";
  if (text.slice(4, 8) === "ftyp" && HEIC_MARKEN.includes(text.slice(8, 12))) {
    throw new RegelFehler("HEIC-Fotos lassen sich hier nicht lesen. Bitte als JPEG speichern; am iPhone: Einstellungen › Kamera › Formate › „Maximale Kompatibilität“.");
  }
  throw new RegelFehler("Diese Art Datei wird nicht angenommen. Möglich sind JPEG, PNG, WebP und PDF.");
}

/** Dateiname für Anzeige und Herunterladen: ohne Pfad und Steuerzeichen, mit der Endung des wirklichen Inhalts. */
export function sauberer(dateiname: string, typ: DateiTyp): string {
  const name = (dateiname.normalize("NFC").split(/[\\/]/).pop() ?? "").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/gu, "").trim();
  const [, stamm, endung = ""] = /^(.*?)(?:\.([A-Za-z0-9]{1,5}))?$/.exec(name) ?? ["", name];
  const passende: readonly string[] = ENDUNGEN[typ];
  return `${Array.from(stamm).slice(0, 150).join("") || (typ === "application/pdf" ? "Dokument" : "Foto")}.${passende.includes(endung.toLowerCase()) ? endung : passende[0]}`;
}
