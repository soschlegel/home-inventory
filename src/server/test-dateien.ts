// Erzeugt kleine Bilder und PDFs für Tests. Nur in *.test.ts verwenden.

import sharp from "sharp";

export type Farbe = { r: number; g: number; b: number };
export const ROT = { r: 220, g: 30, b: 30 };
export const BLAU = { r: 30, g: 30, b: 220 };

export function bild(breite = 40, hoehe = 30, farbe: Farbe = ROT) {
  return sharp({ create: { width: breite, height: hoehe, channels: 3, background: farbe } });
}

/** Ein JPEG, das sich von anderen Nummern im Inhalt unterscheidet. */
export const foto = (nr = 0): Promise<Buffer> => bild(40 + nr, 30).jpeg().toBuffer();

export const pdf = (nr = 0): Buffer => Buffer.from(`%PDF-1.4\n% Nummer ${nr}\ntrailer<<>>\n%%EOF\n`);
