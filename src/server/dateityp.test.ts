import { describe, expect, it } from "vitest";
import { erkenneTyp, sauberer } from "./dateityp";
import { bild, pdf } from "./test-dateien";

describe("erkenneTyp", () => {
  it("erkennt am Inhalt", async () => {
    expect(erkenneTyp(await bild().jpeg().toBuffer())).toBe("image/jpeg");
    expect(erkenneTyp(await bild().png().toBuffer())).toBe("image/png");
    expect(erkenneTyp(await bild().webp().toBuffer())).toBe("image/webp");
    expect(erkenneTyp(pdf())).toBe("application/pdf");
    expect(erkenneTyp(Buffer.concat([Buffer.from("\ufeff\n"), pdf()]))).toBe("application/pdf");
  });

  it("lehnt anderes ab, HEIC mit eigenem Hinweis", async () => {
    const mitMarke = (marke: string) => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from(`ftyp${marke}`), Buffer.alloc(40)]);
    for (const marke of ["heic", "mif1"]) expect(() => erkenneTyp(mitMarke(marke)), marke).toThrow(/HEIC/);
    const andere = [mitMarke("avif"), Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), Buffer.from("<!doctype html><script>1</script>"), Buffer.from("GIF89a"), Buffer.alloc(0), await bild().tiff().toBuffer()];
    for (const inhalt of andere) expect(() => erkenneTyp(inhalt)).toThrow(/Möglich sind JPEG, PNG, WebP und PDF/);
  });
});

it("Dateiname: ohne Pfad und Steuerzeichen, Endung nach dem Inhalt", () => {
  expect(sauberer("C:\\Bilder\\Küche.JPG", "image/jpeg")).toBe("Küche.JPG");
  expect(sauberer("../../etc/passwd", "image/png")).toBe("passwd.png");
  expect(sauberer("foto.png", "image/jpeg")).toBe("foto.jpg");
  expect(sauberer("Rechnung 24.12.2026", "application/pdf")).toBe("Rechnung 24.12.pdf");
  expect(sauberer("a\r\nb\u202egpj.exe", "image/jpeg")).toBe("abgpj.jpg");
  expect(sauberer("", "image/webp")).toBe("Foto.webp");
  expect(sauberer(".pdf", "application/pdf")).toBe("Dokument.pdf");
  expect(sauberer("😀".repeat(300), "image/jpeg")).toBe(`${"😀".repeat(150)}.jpg`);
});
