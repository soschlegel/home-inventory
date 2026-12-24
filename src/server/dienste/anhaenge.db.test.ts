import { existsSync } from "node:fs";
import { mkdir, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { anhangOrt, MAX_JE_ORT } from "@/lib/anhang";
import { NichtAngemeldetFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { dateiPfad, sha256, vorschauPfad } from "@/server/speicher";
import { bild, BLAU, foto, pdf } from "@/server/test-dateien";
import { akteur, hatTestDatenbank, mitFrischerDatenbank } from "@/server/test-hilfe";
import { aktualisiereAnhang, ladeAnhangDatei, ladeAnhangVorschau, legeAnhangAn, loescheAnhang, setzeHauptfoto, sortiereAnhaenge } from "./anhaenge";
import { lagereUm, loescheExemplar, nimmUmlagernZurueck } from "./exemplare";
import { erfasseGegenstand, ladeGegenstand, listeGegenstaende, loescheGegenstand } from "./gegenstaende";
import { raeumeVerwaiste } from "./intern/dateien";
import { ladeInhalt, ladeLagerort, legeLagerortAn, loescheLagerort } from "./lagerorte";
import { legeRaumAn } from "./raeume";

const sitzung = vi.hoisted(() => ({ akteur: vi.fn() }));
vi.mock("@/server/access/akteur", () => ({ verlangeAkteur: sitzung.akteur }));

const admin = akteur("ADMIN");
const editor = akteur("EDITOR");
const viewer = akteur("VIEWER");
const daten = process.env.DATA_DIR!;

async function alleDateien(): Promise<string[]> {
  if (!existsSync(daten)) return [];
  return (await readdir(daten, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name);
}

describe.skipIf(!hatTestDatenbank)("Anhänge", () => {
  mitFrischerDatenbank();
  let gegenstandId: string;
  let exemplarId: string;
  let lagerortId: string;
  let amGegenstand: string;
  let amExemplar: string;
  let amOrt: string;

  beforeEach(async () => {
    await rm(daten, { recursive: true, force: true });
    const raum = await legeRaumAn(editor, { name: "Keller" });
    lagerortId = (await legeLagerortAn(editor, { name: "Regal", liegtIn: `raum:${raum.id}` })).id;
    ({ id: gegenstandId, exemplarId } = await erfasseGegenstand(editor, { name: "Hammer", einheitId: "einheit-stueck", menge: "5", ort: `raum:${raum.id}` }));
    amGegenstand = anhangOrt("gegenstand", gegenstandId);
    amExemplar = anhangOrt("exemplar", exemplarId);
    amOrt = anhangOrt("lagerort", lagerortId);
  });
  afterEach(() => vi.restoreAllMocks());

  const lege = async (ort: string, inhalt: Uint8Array, dateiname = "bild.jpg", rest = {}) => (await legeAnhangAn(editor, ort, { inhalt, dateiname, ...rest })).id;
  const reihe = async (ort = { gegenstandId } as object) =>
    db.anhang.findMany({ where: ort, orderBy: [{ hauptfoto: "desc" }, { reihenfolge: "asc" }], select: { id: true, hauptfoto: true } });
  const hashVon = async (id: string) => (await db.anhang.findUniqueOrThrow({ where: { id } })).sha256;

  describe("anlegen", () => {
    it("speichert das bereinigte Bild unter seinem eigenen Hash", async () => {
      const mitGps = await bild(3000, 1500).withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "52/1 31/1 12/1" } }).jpeg().toBuffer();
      const id = await lege(amGegenstand, mitGps, "Küche.png");
      const a = await db.anhang.findUniqueOrThrow({ where: { id } });
      const gespeichert = await (await ladeAnhangDatei(viewer, id)).lese();
      expect(a).toMatchObject({ art: "FOTO", dateiname: "Küche.jpg", mimeTyp: "image/jpeg", groesse: gespeichert.length, sha256: sha256(gespeichert), hauptfoto: true });
      expect(await sharp(gespeichert).metadata()).toMatchObject({ width: 2560, height: 1280 });
      expect((await sharp(gespeichert).metadata()).exif).toBeUndefined();
      // Nichts sonst auf der Platte: weder das Original mit seiner Position noch eine vorläufige Datei
      expect(await alleDateien()).toEqual([a.sha256]);
      expect(await db.auditLog.findFirst({ where: { objektId: id } })).toMatchObject({ aktion: "anlegen", objektArt: "Anhang", nutzerId: editor.nutzer.id });
    });

    it("schlägt die Art nach Inhalt und Ort vor; PDFs bleiben unverändert und sind nie Fotos", async () => {
      const arten = [];
      for (const ort of [amGegenstand, amExemplar, amOrt]) {
        const id = await lege(ort, pdf(), "x.jpg");
        expect(await (await ladeAnhangDatei(viewer, id)).lese()).toEqual(pdf());
        arten.push(await db.anhang.findUniqueOrThrow({ where: { id }, select: { art: true, dateiname: true, hauptfoto: true } }));
      }
      expect(arten).toEqual(["ANLEITUNG", "RECHNUNG", "SONSTIGES"].map((art) => ({ art, dateiname: "x.pdf", hauptfoto: false })));
      const beleg = await lege(amExemplar, await foto(), "beleg.jpg", { art: "RECHNUNG", titel: " Kassenbon " });
      expect(await db.anhang.findUnique({ where: { id: beleg } })).toMatchObject({ art: "RECHNUNG", titel: "Kassenbon", hauptfoto: false });
      await expect(lege(amGegenstand, pdf(1), "x.pdf", { art: "FOTO" })).rejects.toMatchObject({ status: 400 });
    });

    it("lehnt ab, was nicht passt, und hinterlässt nichts", async () => {
      await expect(lege(amGegenstand, Buffer.from("<html>"), "foto.jpg")).rejects.toMatchObject({ status: 422 });
      await expect(lege(amGegenstand, Buffer.alloc(0))).rejects.toThrow(/leer/);
      await expect(lege(amGegenstand, Buffer.alloc(25 * 1024 * 1024 + 1))).rejects.toMatchObject({ status: 413 });
      for (const ort of ["gegenstand:weg", "exemplar:weg", "lagerort:weg", "raum:x", ""]) await expect(lege(ort, await foto()), ort).rejects.toMatchObject({ status: 404 });
      expect([await db.anhang.count(), await alleDateien()]).toEqual([0, []]);
    });

    it("derselbe Inhalt: am selben Ort kein zweiter Anhang, anderswo ein Anhang mit derselben Datei", async () => {
      const erster = await legeAnhangAn(editor, amGegenstand, { inhalt: await foto(), dateiname: "a.jpg" });
      expect(await legeAnhangAn(editor, amGegenstand, { inhalt: await foto(), dateiname: "b.jpg" })).toEqual({ id: erster.id, neu: false });
      expect((await legeAnhangAn(editor, amOrt, { inhalt: await foto(), dateiname: "c.jpg" })).neu).toBe(true);
      expect([await db.anhang.count(), (await alleDateien()).length]).toEqual([2, 1]);
      const gleichzeitig = await Promise.all([1, 2, 3, 4].map(async () => legeAnhangAn(editor, amExemplar, { inhalt: await foto(), dateiname: "d.jpg" })));
      expect(gleichzeitig.filter((e) => e.neu)).toHaveLength(1);
    });

    it("stellt eine fehlende Datei beim erneuten Hochladen wieder her", async () => {
      const id = await lege(amGegenstand, await foto());
      await rm(dateiPfad(await hashVon(id)));
      vi.spyOn(console, "error").mockImplementation(() => {});
      await expect((await ladeAnhangDatei(viewer, id)).lese()).rejects.toMatchObject({ status: 404 });
      await lege(amGegenstand, await foto());
      await expect((await ladeAnhangDatei(viewer, id)).lese()).resolves.toBeTruthy();
    });

    it(`höchstens ${MAX_JE_ORT} je Ort, auch gleichzeitig`, async () => {
      await db.anhang.createMany({
        data: Array.from({ length: MAX_JE_ORT - 1 }, (_, i) => ({ gegenstandId, art: "SONSTIGES" as const, dateiname: "x.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: String(i) })),
      });
      const ergebnisse = await Promise.allSettled([1, 2, 3].map((nr) => lege(amGegenstand, pdf(nr))));
      expect(ergebnisse.filter((e) => e.status === "fulfilled")).toHaveLength(1);
      expect([await db.anhang.count(), (await alleDateien()).length]).toEqual([MAX_JE_ORT, 1]);
    });
  });

  describe("Hauptfoto und Reihenfolge", () => {
    it("das erste Foto wird es von selbst; nach Löschen oder Umwidmen rückt das nächste nach", async () => {
      const dokument = await lege(amGegenstand, pdf());
      const [a, b, c] = [await lege(amGegenstand, await foto(1)), await lege(amGegenstand, await foto(2)), await lege(amGegenstand, await foto(3))];
      expect((await reihe()).map((x) => x.id)).toEqual([a, dokument, b, c]);
      await sortiereAnhaenge(editor, amGegenstand, [dokument, a, c, b]);
      await loescheAnhang(admin, a);
      expect((await reihe())[0]).toEqual({ id: c, hauptfoto: true });
      await aktualisiereAnhang(editor, c, 1, { art: "RECHNUNG" });
      expect((await reihe())[0]).toEqual({ id: b, hauptfoto: true });
      await loescheAnhang(admin, b);
      expect((await reihe()).some((x) => x.hauptfoto)).toBe(false);
      await aktualisiereAnhang(editor, c, 2, { art: "FOTO" });
      expect((await reihe())[0]).toEqual({ id: c, hauptfoto: true });
      await expect(setzeHauptfoto(editor, dokument)).rejects.toMatchObject({ status: 422 });
    });

    it("bleibt genau eines, wenn mehrere gleichzeitig gesetzt werden", async () => {
      const ids = [];
      for (const nr of [1, 2, 3, 4]) ids.push(await lege(amGegenstand, await foto(nr)));
      await Promise.all([...ids, ...ids].map((id) => setzeHauptfoto(editor, id)));
      expect((await reihe()).filter((x) => x.hauptfoto)).toHaveLength(1);
      // Die Datenbank selbst lässt kein zweites zu.
      await expect(db.anhang.updateMany({ where: { gegenstandId }, data: { hauptfoto: true } })).rejects.toThrow();
    });

    it("auch gleichzeitig hochgeladene erste Fotos ergeben eines", async () => {
      await Promise.all([1, 2, 3].map(async (nr) => lege(amOrt, await foto(nr))));
      expect((await reihe({ lagerortId })).map((x) => x.hauptfoto)).toEqual([true, false, false]);
    });

    it("Sortieren verlangt genau die vorhandenen Anhänge", async () => {
      const [a, b] = [await lege(amGegenstand, await foto(1)), await lege(amGegenstand, await foto(2))];
      for (const ids of [[a], [a, a], [a, b, "fremd"], []]) await expect(sortiereAnhaenge(editor, amGegenstand, ids)).rejects.toMatchObject({ status: 409 });
    });
  });

  describe("löschen und aufräumen", () => {
    it("die Datei geht erst mit dem letzten Verweis, samt Vorschaubildern", async () => {
      const a = await lege(amGegenstand, await foto());
      const b = await lege(amOrt, await foto());
      const hash = await hashVon(a);
      await (await ladeAnhangVorschau(viewer, a, "160")).lese();
      expect(existsSync(vorschauPfad(hash, 160))).toBe(true);
      await loescheAnhang(admin, a);
      expect([existsSync(dateiPfad(hash)), existsSync(vorschauPfad(hash, 160))]).toEqual([true, true]);
      await loescheAnhang(admin, b);
      expect(await alleDateien()).toEqual([]);
    });

    it("gleichzeitig löschen und dasselbe hochladen: Kein Anhang verliert seine Datei", async () => {
      const inhalt = await foto();
      for (let runde = 0; runde < 15; runde++) {
        const alt = await lege(amGegenstand, inhalt);
        const hash = await hashVon(alt);
        const [, neu] = await Promise.all([loescheAnhang(admin, alt), lege(amOrt, inhalt), lege(amExemplar, inhalt)]);
        expect(existsSync(dateiPfad(hash)), `Runde ${runde}`).toBe(true);
        await Promise.all((await db.anhang.findMany()).map((x) => loescheAnhang(admin, x.id)));
        expect(neu).toBeTruthy();
        expect(await alleDateien(), `Runde ${runde}`).toEqual([]);
      }
    });

    it("Gegenstand, Exemplar und Lagerort nehmen ihre Anhänge und Dateien mit; Geteiltes bleibt", async () => {
      await lege(amGegenstand, await foto(1));
      await lege(amExemplar, await foto(2));
      await lege(amOrt, await foto(1));
      await lege(amOrt, await foto(3));
      await loescheExemplar(admin, exemplarId);
      expect((await alleDateien()).length).toBe(2);
      await loescheGegenstand(admin, gegenstandId);
      expect([await db.anhang.count(), (await alleDateien()).length]).toEqual([2, 2]);
      await loescheLagerort(admin, lagerortId);
      expect([await db.anhang.count(), await alleDateien()]).toEqual([0, []]);
    });

    it("mit einem Gegenstand gehen auch die Dateien seiner Exemplare", async () => {
      await lege(amExemplar, await foto());
      await loescheGegenstand(admin, gegenstandId, 1);
      expect(await alleDateien()).toEqual([]);
    });

    it("Wartung entfernt Verwaistes erst nach 24 Stunden und nie Benutztes", async () => {
      const benutzt = await hashVon(await lege(amGegenstand, await foto()));
      const [alt, neu] = ["a".repeat(64), "b".repeat(64)];
      const vorschau = vorschauPfad("c".repeat(64), 480);
      const vorlaeufig = join(daten, "tmp", "rest");
      for (const pfad of [dateiPfad(alt), dateiPfad(neu), vorschau, vorlaeufig]) {
        await mkdir(join(pfad, ".."), { recursive: true });
        await writeFile(pfad, "x");
      }
      const gestern = new Date(Date.now() - 25 * 60 * 60 * 1000);
      for (const pfad of [dateiPfad(benutzt), dateiPfad(alt), vorschau, vorlaeufig]) await utimes(pfad, gestern, gestern);
      await raeumeVerwaiste();
      expect((await alleDateien()).sort()).toEqual([benutzt, neu].sort());
    });
  });

  it("Umlagern mit Teilen: Anhänge bleiben beim Rest; Rückgängig geht, solange am Teil nichts hängt", async () => {
    await lege(amExemplar, pdf());
    const erste = await lagereUm(editor, exemplarId, 1, { ort: `lagerort:${lagerortId}`, menge: "2" });
    expect(await db.anhang.count({ where: { exemplarId: erste.id } })).toBe(0);
    await nimmUmlagernZurueck(editor, erste);
    const zweite = await lagereUm(editor, exemplarId, 3, { ort: `lagerort:${lagerortId}`, menge: "2" });
    await lege(anhangOrt("exemplar", zweite.id), await foto());
    await expect(nimmUmlagernZurueck(editor, zweite)).rejects.toThrow(/hängen schon Dateien/);
    expect(await db.anhang.count()).toBe(2);
  });

  it("Seiten bekommen Anhänge und das Hauptfoto", async () => {
    const [a, b] = [await lege(amGegenstand, await foto(1)), await lege(amGegenstand, await foto(2))];
    await setzeHauptfoto(editor, b);
    await lege(amExemplar, pdf());
    await lege(amOrt, await foto(3));
    const g = await ladeGegenstand(viewer, gegenstandId);
    expect([g.anhaenge.map((x) => x.id), g.exemplare[0].anhaenge.length]).toEqual([[b, a], 1]);
    expect(JSON.stringify(g)).not.toContain(await hashVon(a));
    expect((await listeGegenstaende(viewer)).eintraege[0].bild).toBe(b);
    const { raumId } = await db.exemplar.findUniqueOrThrow({ where: { id: exemplarId } });
    expect((await ladeInhalt(viewer, { art: "raum", id: raumId! })).eintraege[0].bild).toBe(b);
    expect((await ladeLagerort(viewer, lagerortId)).anhaenge).toHaveLength(1);
  });

  it("Vorschau: feste Größen, nur für Bilder, einmal gerechnet", async () => {
    const id = await lege(amGegenstand, await bild(2000, 1000, BLAU).jpeg().toBuffer());
    const bilder = await Promise.all([1, 2, 3].map(async () => (await ladeAnhangVorschau(viewer, id, "480")).lese()));
    expect((await sharp(bilder[0]).metadata()).width).toBe(480);
    expect((await alleDateien()).length).toBe(2);
    for (const kante of ["161", "", null, "99999", "160.0x"]) await expect(ladeAnhangVorschau(viewer, id, kante), String(kante)).rejects.toMatchObject({ status: 400 });
    await expect(ladeAnhangVorschau(viewer, await lege(amGegenstand, pdf()), "160")).rejects.toMatchObject({ status: 404 });
  });

  it("Pfade entstehen nur aus gültigen Hashes", () => {
    for (const hash of ["", "../../etc/passwd", "A".repeat(64), "a".repeat(63), `${"a".repeat(64)}/../x`, `${"a".repeat(64)}\n`]) {
      expect(() => dateiPfad(hash), hash).toThrow(/Ungültiger Hash/);
      expect(() => vorschauPfad(hash, 160), hash).toThrow(/Ungültiger Hash/);
    }
    expect(dateiPfad("ab".repeat(32))).toBe(join(daten, "files", "ab", "ab".repeat(32)));
  });

  describe("Routen", () => {
    const hochladen = async (kopf: Record<string, string>, body: BodyInit) => {
      const { POST } = await import("@/app/api/internal/attachments/route");
      return POST(new Request(`http://localhost:3500/api/internal/attachments?target=${encodeURIComponent(amGegenstand)}`, {
        method: "POST", body, headers: { host: "localhost:3500", origin: "http://localhost:3500", ...kopf }, duplex: "half",
      } as RequestInit));
    };
    const hole = async (was: "datei" | "vorschau", id: string, kopf = {}) => {
      const { GET } = was === "datei" ? await import("@/app/api/attachments/[id]/file/route") : await import("@/app/api/attachments/[id]/preview/route");
      return GET(new Request(`http://localhost:3500/api/attachments/${id}/${was === "datei" ? "file" : "preview"}?size=160`, { headers: kopf }), { params: Promise.resolve({ id }) });
    };
    const ungelesen = () => {
      const stand = { gelesen: 0 };
      return { stand, strom: new ReadableStream<Uint8Array>({ pull(c) { stand.gelesen++; c.enqueue(new Uint8Array(1024)); } }, { highWaterMark: 0 }) };
    };

    it("Hochladen: ohne Sitzung, ohne Recht und von fremder Seite abgelehnt, bevor der Körper gelesen wird", async () => {
      for (const [status, wer, kopf] of [
        [401, () => Promise.reject(new NichtAngemeldetFehler()), {}],
        [403, () => Promise.resolve(viewer), {}],
        [403, () => Promise.resolve(admin), { origin: "https://boese.example" }],
      ] as const) {
        sitzung.akteur.mockImplementation(wer);
        const { stand, strom } = ungelesen();
        expect((await hochladen(kopf, strom)).status).toBe(status);
        expect(stand.gelesen).toBe(0);
      }
      expect(await db.anhang.count()).toBe(0);
    });

    it("Hochladen: nimmt die Datei mit ihrem Namen an und bricht über 25 MB ab", async () => {
      sitzung.akteur.mockResolvedValue(editor);
      const gut = await hochladen({ "x-dateiname": encodeURIComponent("Schöner Hammer.jpg") }, new Uint8Array(await foto()));
      expect([gut.status, gut.headers.get("x-content-type-options"), gut.headers.get("cache-control")]).toEqual([200, "nosniff", "no-store"]);
      const { id } = await gut.json();
      expect((await db.anhang.findUniqueOrThrow({ where: { id } })).dateiname).toBe("Schöner Hammer.jpg");
      const endlos = ungelesen();
      expect((await hochladen({}, endlos.strom)).status).toBe(413);
      expect(endlos.stand.gelesen).toBeLessThan(26 * 1024);
    });

    it("Datei und Vorschau: ohne Sitzung nichts, auch nicht mit gültiger Id oder bekanntem ETag", async () => {
      const id = await lege(amGegenstand, await foto());
      sitzung.akteur.mockResolvedValue(viewer);
      const etag = { datei: (await hole("datei", id)).headers.get("etag")!, vorschau: (await hole("vorschau", id)).headers.get("etag")! };
      sitzung.akteur.mockRejectedValue(new NichtAngemeldetFehler());
      for (const was of ["datei", "vorschau"] as const) {
        const antwort = await hole(was, id, { "if-none-match": etag[was] });
        expect([antwort.status, await antwort.json()]).toEqual([401, { fehler: "Nicht angemeldet." }]);
      }
      sitzung.akteur.mockResolvedValue({ nutzer: { ...viewer.nutzer, rolle: "GAST" } });
      expect((await hole("datei", id)).status).toBe(403);
    });

    it("Kopfzeilen, ETag und unbekannte Ids", async () => {
      sitzung.akteur.mockResolvedValue(viewer);
      const id = await lege(amGegenstand, await foto(), "Grün.jpg");
      for (const [was, typ] of [["datei", "image/jpeg"], ["vorschau", "image/webp"]] as const) {
        const antwort = await hole(was, id);
        expect(antwort.headers.get("content-type")).toBe(typ);
        expect(antwort.headers.get("cache-control")).toBe("private, no-cache");
        expect(antwort.headers.get("x-content-type-options")).toBe("nosniff");
        expect(antwort.headers.get("content-security-policy")).toMatch(/default-src 'none'.*sandbox$/);
        expect(antwort.headers.get("content-disposition")).toContain("filename*=UTF-8''Gr%C3%BCn.");
        const nochmal = await hole(was, id, { "if-none-match": `"anders", W/${antwort.headers.get("etag")}` });
        expect([nochmal.status, await nochmal.text()]).toEqual([304, ""]);
        expect((await hole(was, "gibt-es-nicht")).status).toBe(404);
      }
    });
  });

  it("Betrachter ändern nichts, Bearbeiter löschen nichts", async () => {
    const id = await lege(amGegenstand, await foto());
    await expect(legeAnhangAn(viewer, amGegenstand, { inhalt: await foto(1), dateiname: "" })).rejects.toThrow(VerbotenFehler);
    await expect(loescheAnhang(editor, id)).rejects.toThrow(VerbotenFehler);
    expect(await db.anhang.count()).toBe(1);
  });
});

it("der Worker lädt sharp nicht", async () => {
  vi.resetModules();
  vi.doMock("sharp", () => {
    throw new Error("sharp gehört nicht in den Worker");
  });
  const { registriereAlleJobArten } = await import("@/server/jobs/arten");
  expect(registriereAlleJobArten).not.toThrow();
  await expect(import("@/server/bilder")).rejects.toThrow();
  vi.doUnmock("sharp");
});
