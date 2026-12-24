// Bilder annehmen und verkleinern. Einzige Stelle mit sharp; nicht vom Worker aus einbinden.

import sharp from "sharp";
import type { VorschauKante } from "@/lib/anhang";
import { RegelFehler } from "@/server/access/fehler";

/** Längste Kante gespeicherter Bilder */
export const BILD_KANTE = 2560;
/**
 * Mehr Bildpunkte nimmt die App nicht an: Wenige Kilobyte können ein Bild beschreiben, das ausgepackt den Speicher füllt. Kameras
 * liegen darunter; noch größere Fotos verkleinert schon der Browser.
 */
export const MAX_PIXEL = 120_000_000;

const UNLESBAR = "Das Bild ist beschädigt und lässt sich nicht lesen.";

/** Höchstens zwei Bilder gleichzeitig: Ausgepackt braucht eines leicht einige hundert Megabyte. */
let frei = 2;
const wartende: (() => void)[] = [];
async function mitPlatz<T>(arbeit: () => Promise<T>): Promise<T> {
  if (frei > 0) frei--;
  else await new Promise<void>((weiter) => wartende.push(weiter));
  try {
    return await arbeit();
  } finally {
    const naechster = wartende.shift();
    if (naechster) naechster();
    else frei++;
  }
}

/**
 * Bringt ein Bild in die Form, in der es gespeichert wird: aufrecht, höchstens BILD_KANTE groß, neu kodiert und ohne Metadaten
 * (Fotos aus der Wohnung tragen sonst ihre GPS-Position mit). Das Format bleibt.
 */
export async function bereinigeBild(inhalt: Uint8Array, typ: "image/jpeg" | "image/png" | "image/webp"): Promise<Buffer> {
  const format = typ.slice("image/".length) as "jpeg" | "png" | "webp";
  const masse = await sharp(inhalt, { limitInputPixels: false }).metadata().catch(() => null);
  if (!masse?.width || !masse.height || masse.format !== format) throw new RegelFehler(UNLESBAR);
  if (masse.width * masse.height > MAX_PIXEL) {
    throw new RegelFehler(`Das Bild hat mit ${masse.width} × ${masse.height} zu viele Bildpunkte (höchstens ${MAX_PIXEL / 1_000_000} Megapixel).`);
  }
  return mitPlatz(async () => {
    const bild = sharp(inhalt, { limitInputPixels: MAX_PIXEL, failOn: "error" })
      .timeout({ seconds: 60 })
      .autoOrient()
      .resize({ width: BILD_KANTE, height: BILD_KANTE, fit: "inside", withoutEnlargement: true });
    const fertig = format === "jpeg" ? bild.jpeg({ quality: 85, mozjpeg: true }) : format === "webp" ? bild.webp({ quality: 85 }) : bild.png({ compressionLevel: 9 });
    try {
      return await fertig.toBuffer();
    } catch {
      throw new RegelFehler(UNLESBAR);
    }
  });
}

/** Vorschaubild eines gespeicherten Bilds */
export function verkleinere(inhalt: Uint8Array, kante: VorschauKante): Promise<Buffer> {
  return mitPlatz(() =>
    sharp(inhalt, { limitInputPixels: MAX_PIXEL }).resize({ width: kante, height: kante, fit: "inside", withoutEnlargement: true }).webp({ quality: kante > 200 ? 80 : 75 }).toBuffer(),
  );
}
