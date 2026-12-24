import { crc32 } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { BILD_KANTE, bereinigeBild, MAX_PIXEL, verkleinere } from "./bilder";
import { bild, BLAU, foto, ROT } from "./test-dateien";

const GPS = { IFD0: { Make: "Testkamera" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "52/1 31/1 12/1", GPSLongitudeRef: "E", GPSLongitude: "13/1 24/1 36/1" } };

/** Ein winziges PNG, dessen Kopf eine riesige Fläche behauptet */
async function bombe(breite: number, hoehe: number): Promise<Buffer> {
  const png = Buffer.from(await bild().png().toBuffer());
  png.writeUInt32BE(breite, 16);
  png.writeUInt32BE(hoehe, 20);
  png.writeUInt32BE(crc32(png.subarray(12, 29)), 29);
  return png;
}

describe("bereinigeBild", () => {
  it("entfernt GPS und alle anderen Metadaten", async () => {
    const mitGps = await bild().withExif(GPS).withXmp("<x:xmpmeta xmlns:x='adobe:ns:meta/'/>").jpeg().toBuffer();
    const vorher = await sharp(mitGps).metadata();
    // Kennung des GPS-Verzeichnisses (0x8825): Das Ausgangsbild enthält wirklich eine Position.
    expect([vorher.exif?.includes(Buffer.from([0x25, 0x88])) || vorher.exif?.includes(Buffer.from([0x88, 0x25])), Boolean(vorher.xmp)]).toEqual([true, true]);
    const sauber = await bereinigeBild(mitGps, "image/jpeg");
    const nachher = await sharp(sauber).metadata();
    expect([nachher.exif, nachher.xmp, nachher.iptc, nachher.icc]).toEqual([undefined, undefined, undefined, undefined]);
    for (const text of ["Exif", "Testkamera", "xmpmeta"]) expect(sauber.includes(text), text).toBe(false);

    for (const [typ, roh] of [
      ["image/png", await bild().withExif(GPS).png().toBuffer()],
      ["image/webp", await bild().withExif(GPS).webp().toBuffer()],
    ] as const) {
      expect((await sharp(roh).metadata()).exif, typ).toBeDefined();
      const ergebnis = await bereinigeBild(roh, typ);
      expect((await sharp(ergebnis).metadata()).exif, typ).toBeUndefined();
      expect(ergebnis.includes("Testkamera"), typ).toBe(false);
    }
  });

  it("dreht nach der Angabe der Kamera", async () => {
    const quer = await bild(40, 20, ROT).composite([{ input: await bild(20, 20, BLAU).png().toBuffer(), left: 20, top: 0 }]).withMetadata({ orientation: 6 }).jpeg({ quality: 100 }).toBuffer();
    const { data, info } = await sharp(await bereinigeBild(quer, "image/jpeg")).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([20, 40]);
    const oben = data.subarray((5 * info.width + 10) * info.channels);
    const unten = data.subarray((35 * info.width + 10) * info.channels);
    expect(oben[0]).toBeGreaterThan(oben[2]);
    expect(unten[2]).toBeGreaterThan(unten[0]);
  });

  it("verkleinert auf die größte Kante und vergrößert nie; das Format bleibt, Durchsichtiges auch", async () => {
    const gross = await sharp(await bereinigeBild(await bild(4000, 1000).jpeg().toBuffer(), "image/jpeg")).metadata();
    expect([gross.width, gross.height, gross.format]).toEqual([BILD_KANTE, 640, "jpeg"]);
    const durchsichtig = await sharp({ create: { width: 10, height: 10, channels: 4, background: { ...ROT, alpha: 0.5 } } }).png().toBuffer();
    const klein = await sharp(await bereinigeBild(durchsichtig, "image/png")).metadata();
    expect([klein.width, klein.format, klein.hasAlpha]).toEqual([10, "png", true]);
  });

  it("gleicher Inhalt ergibt gleiche Bytes", async () => {
    expect((await bereinigeBild(await foto(), "image/jpeg")).equals(await bereinigeBild(await foto(), "image/jpeg"))).toBe(true);
  });

  it("lehnt zu viele Bildpunkte ab, ohne sie auszupacken", async () => {
    const beginn = Date.now();
    await expect(bereinigeBild(await bombe(MAX_PIXEL / 1000 + 1, 1000), "image/png")).rejects.toThrow(/zu viele Bildpunkte \(höchstens 120 Megapixel\)/);
    await expect(bereinigeBild(await bombe(60_000, 60_000), "image/png")).rejects.toThrow(/zu viele Bildpunkte/);
    expect(Date.now() - beginn).toBeLessThan(2000);
  });

  it("lehnt Abgeschnittenes und falsch Gekennzeichnetes ab", async () => {
    const jpeg = await bild(600, 400).jpeg().toBuffer();
    await expect(bereinigeBild(jpeg.subarray(0, jpeg.length / 2), "image/jpeg")).rejects.toThrow(/beschädigt/);
    await expect(bereinigeBild(Buffer.from("\xff\xd8\xffkein Bild", "latin1"), "image/jpeg")).rejects.toThrow(/beschädigt/);
  });
});

it("Vorschaubilder: WebP in der gewünschten Kante", async () => {
  const masse = await sharp(await verkleinere(await bild(800, 1600).jpeg().toBuffer(), 480)).metadata();
  expect([masse.format, masse.width, masse.height]).toEqual(["webp", 240, 480]);
});
