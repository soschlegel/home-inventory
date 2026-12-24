"use client";

// Verkleinert Kamerafotos schon im Browser, damit das Hochladen am Handy schnell geht. Nur Komfort: Der Server prüft und kodiert jedes
// Bild selbst neu. Gelingt es hier nicht, geht das Original auf die Reise.

const KANTE = 2560;
/** Etwas höher als am Server, weil dort ein zweites Mal kodiert wird. */
const QUALITAET = 0.88;
const KLEIN_GENUG = 1024 * 1024;

/** Manche Browser verfälschen gelesene Bilder absichtlich (Schutz vor Wiedererkennung); dann nicht verkleinern. */
function leinwandVerlaesslich(): boolean {
  const leinwand = document.createElement("canvas");
  leinwand.width = leinwand.height = 16;
  const stift = leinwand.getContext("2d");
  if (!stift) return false;
  stift.fillStyle = "rgb(200, 40, 90)";
  stift.fillRect(0, 0, 16, 16);
  const punkte = stift.getImageData(0, 0, 16, 16).data;
  return punkte.every((wert, i) => Math.abs(wert - [200, 40, 90, 255][i % 4]) <= 3);
}

/** JPEG höchstens 2560 px groß; PNG, WebP und PDF bleiben, wie sie sind. HEIC wird zu JPEG, wo der Browser es lesen kann (Safari). */
export async function verkleinereFoto(original: File): Promise<File> {
  if (!/^image\/(jpeg|hei[cf])$/.test(original.type) && !/\.hei[cf]$/i.test(original.name)) return original;
  let bild: ImageBitmap | null = null;
  try {
    bild = await createImageBitmap(original, { imageOrientation: "from-image" });
    const lang = Math.max(bild.width, bild.height);
    const istJpeg = original.type === "image/jpeg";
    if ((istJpeg && lang <= KANTE && original.size <= KLEIN_GENUG) || !leinwandVerlaesslich()) return original;
    const massstab = Math.min(1, KANTE / lang);
    const leinwand = document.createElement("canvas");
    leinwand.width = Math.max(1, Math.round(bild.width * massstab));
    leinwand.height = Math.max(1, Math.round(bild.height * massstab));
    const stift = leinwand.getContext("2d");
    if (!stift) return original;
    stift.imageSmoothingQuality = "high";
    stift.drawImage(bild, 0, 0, leinwand.width, leinwand.height);
    const jpeg = await new Promise<Blob | null>((fertig) => leinwand.toBlob(fertig, "image/jpeg", QUALITAET));
    if (jpeg?.type !== "image/jpeg" || (istJpeg && jpeg.size >= original.size)) return original;
    return new File([jpeg], `${original.name.replace(/\.[^.]*$/, "") || "Foto"}.jpg`, { type: "image/jpeg" });
  } catch {
    return original;
  } finally {
    bild?.close();
  }
}
