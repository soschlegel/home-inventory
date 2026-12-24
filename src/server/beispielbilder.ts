// Fotos und Dokumente für die Beispieldaten: selbst gezeichnete Bilder und kleine PDFs, kein fremdes Material.

import sharp from "sharp";
import { anhangOrt, type AnhangArt, type AnhangOrt } from "@/lib/anhang";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeAnhangAn } from "@/server/dienste/anhaenge";
import { dateiPfad, leseDatei } from "@/server/speicher";

/** Je Motiv eine Zeichnung um den Nullpunkt, etwa 600 × 600 groß */
const MOTIVE = {
  akkuschrauber: `<rect x="-260" y="-170" width="360" height="130" rx="50" fill="#1f5f8b"/><rect x="-260" y="-120" width="360" height="26" fill="#164866"/><path d="M100-150h70l50 45v0l-50 45h-70z" fill="#2b2b2e"/><rect x="215" y="-114" width="90" height="16" rx="4" fill="#9aa0a6"/><path d="M-150-45h120l36 230h-130z" fill="#1f5f8b"/><rect x="-60" y="-35" width="46" height="60" rx="14" fill="#c8362f"/><rect x="-170" y="180" width="220" height="90" rx="20" fill="#2b2b2e"/><rect x="-140" y="210" width="60" height="12" rx="6" fill="#7bc47f"/>`,
  akku: `<rect x="-200" y="-110" width="400" height="230" rx="36" fill="#2b2b2e"/><rect x="-130" y="-160" width="260" height="70" rx="18" fill="#3a3a3f"/><rect x="-150" y="-40" width="300" height="90" rx="14" fill="#1f5f8b"/><circle cx="-90" cy="85" r="10" fill="#7bc47f"/><circle cx="-55" cy="85" r="10" fill="#7bc47f"/><circle cx="-20" cy="85" r="10" fill="#555"/>`,
  hammer: `<g transform="rotate(-38)"><rect x="-26" y="-140" width="52" height="430" rx="22" fill="#b0763f"/><rect x="-26" y="120" width="52" height="170" rx="22" fill="#8a3324"/><path d="M-150-240h210l90 40v30l-90 30h-210z" fill="#70757c"/><rect x="-190" y="-250" width="60" height="120" rx="10" fill="#4e5359"/></g>`,
  kamera: `<path d="M-100-190h200l40 60h-280z" fill="#2f3136"/><rect x="-290" y="-140" width="580" height="350" rx="44" fill="#2f3136"/><rect x="-290" y="-60" width="580" height="190" fill="#1c1d20"/><circle cy="35" r="155" fill="#3f4249"/><circle cy="35" r="118" fill="#15171a"/><circle cy="35" r="78" fill="#27476b"/><circle cx="-26" cy="8" r="24" fill="#a9c8e8"/><rect x="180" y="-115" width="70" height="34" rx="8" fill="#c8362f"/>`,
  dose: `<path d="M-170-210v420c0 60 340 60 340 0v-420z" fill="#d8d4cd"/><path d="M-170-140v280c0 60 340 60 340 0v-280c0 60-340 60-340 0z" fill="#b8322a"/><circle cy="60" r="86" fill="#e8573f"/><path d="M-50-20c20-40 80-40 100 0l-50 24z" fill="#4c8c4a"/><ellipse cy="-210" rx="170" ry="44" fill="#efece6"/><ellipse cy="-210" rx="140" ry="32" fill="#c9c5bd"/>`,
  lampe: `<path d="M-90 90c0-70-90-110-90-220a180 180 0 0 1 360 0c0 110-90 150-90 220z" fill="#fff3cf"/><path d="M-90 90c0-70-90-110-90-220 0-60 30-120 80-150-20 60-20 280 60 370z" fill="#fffaf0"/><rect x="-80" y="95" width="160" height="110" rx="12" fill="#8d9299"/><rect x="-80" y="120" width="160" height="14" fill="#6c7178"/><rect x="-80" y="155" width="160" height="14" fill="#6c7178"/><rect x="-36" y="205" width="72" height="34" rx="12" fill="#3a3d42"/>`,
  kugeln: `<circle cx="-130" cy="40" r="150" fill="#b3261e"/><circle cx="-180" cy="-20" r="34" fill="#f0a39d"/><rect x="-152" y="-138" width="44" height="34" rx="6" fill="#d6b252"/><circle cx="150" cy="110" r="120" fill="#8f1d18"/><circle cx="112" cy="66" r="26" fill="#e08d87"/><rect x="132" y="-36" width="36" height="30" rx="6" fill="#d6b252"/>`,
  koffer: `<path d="M-90-280h180v110h-40v-66h-100v66h-40z" fill="#4a4d52"/><rect x="-210" y="-180" width="420" height="430" rx="46" fill="#2f7d74"/><path d="M-110-180v430M0-180v430M110-180v430" stroke="#256159" stroke-width="16"/><circle cx="-140" cy="268" r="26" fill="#26282b"/><circle cx="140" cy="268" r="26" fill="#26282b"/>`,
  regal: `<path d="M-280-290v580M280-290v580" stroke="#5a6067" stroke-width="26"/><path d="M-290-130h580M-290 70h580M-290 260h580" stroke="#8a9098" stroke-width="22"/><rect x="-240" y="-240" width="200" height="98" fill="#c08a4f"/><rect x="0" y="-262" width="150" height="120" fill="#a8733c"/><rect x="-230" y="-60" width="150" height="118" rx="8" fill="#3d7ea6"/><rect x="-50" y="-40" width="260" height="98" rx="8" fill="#d8d4cd"/><rect x="-200" y="130" width="360" height="118" fill="#b7834a"/>`,
  kiste: `<path d="M-280-60h560l-30 300h-500z" fill="#c08a4f"/><path d="M-280-60l-60-90h560l60 90zM280-60l60-90h-60z" fill="#a8733c"/><rect x="-60" y="40" width="120" height="70" rx="8" fill="#f0e6d6"/><circle cx="-130" cy="-100" r="56" fill="#b3261e"/><circle cx="20" cy="-110" r="48" fill="#d6b252"/><circle cx="140" cy="-96" r="52" fill="#2e6b3f"/>`,
  bon: `<path d="M-170-300h340v570l-34 30-34-30-34 30-34-30-34 30-34-30-34 30-34-30-34 30-34-30z" fill="#fdfcf8"/><path d="M-90-240h180M-130-160h150M-130-120h110M-130-80h170M80-160h50M90-120h40M80-80h50" stroke="#777" stroke-width="12"/><path d="M-130 0h260" stroke="#222" stroke-width="20"/><path d="M-120 90v90M-96 90v90M-60 90v90M-40 90v90M0 90v90M20 90v90M60 90v90M90 90v90M120 90v90" stroke="#222" stroke-width="10"/>`,
} as const;

type Motiv = keyof typeof MOTIVE;
interface Aufnahme {
  /** „quer“ 4:3, „hoch“ 3:4 */
  lage?: "quer" | "hoch";
  drehung?: number;
  nah?: number;
  grund?: string;
}

function zeichne(motiv: Motiv, { lage = "quer", drehung = 0, nah = 1, grund = "#d9cfc0" }: Aufnahme): Promise<Buffer> {
  const [b, h] = lage === "quer" ? [1600, 1200] : [1200, 1600];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${b}" height="${h}" viewBox="0 0 ${b} ${h}">
    <defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${grund}"/><stop offset="1" stop-color="${grund}" stop-opacity=".72"/></linearGradient></defs>
    <rect width="${b}" height="${h}" fill="#fff"/><rect width="${b}" height="${h}" fill="url(#g)"/>
    <rect y="${h * 0.68}" width="${b}" height="${h * 0.32}" fill="#000" fill-opacity=".09"/>
    <ellipse cx="${b / 2}" cy="${h / 2 + 470 * nah}" rx="${430 * nah}" ry="${46 * nah}" fill="#000" fill-opacity=".16"/>
    <g transform="translate(${b / 2} ${h / 2 + 40}) rotate(${drehung}) scale(${1.45 * nah})">${MOTIVE[motiv]}</g></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
}

/** Eine Seite A4 mit Überschrift und Zeilen; Umlaute gehen über WinAnsi. */
export function schreibePdf(titel: string, zeilen: string[]): Buffer {
  const text = (s: string) => `(${s.replace(/[\\()]/g, "\\$&")})`;
  const inhalt = `BT /F1 22 Tf 60 770 Td ${text(titel)} Tj /F1 12 Tf 0 -20 Td ${zeilen.map((z) => `0 -20 Td ${text(z)} Tj`).join(" ")} ET`;
  const objekte = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(inhalt, "latin1")} >>\nstream\n${inhalt}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let pdf = "%PDF-1.4\n";
  const stellen = objekte.map((o, i) => {
    const stelle = pdf.length;
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return stelle;
  });
  const tabelle = pdf.length;
  pdf += `xref\n0 ${objekte.length + 1}\n0000000000 65535 f \n${stellen.map((s) => `${String(s).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objekte.length + 1} /Root 1 0 R >>\nstartxref\n${tabelle}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

interface Vorlage {
  ort: [art: AnhangOrt["art"], id: string];
  datei: string;
  titel?: string;
  art?: AnhangArt;
  inhalt: () => Buffer | Promise<Buffer>;
}

const bild = (ort: Vorlage["ort"], datei: string, motiv: Motiv, aufnahme: Aufnahme = {}, rest: Partial<Vorlage> = {}): Vorlage => ({ ort, datei: `${datei}.jpg`, inhalt: () => zeichne(motiv, aufnahme), ...rest });

const SCHRAUBER = "bsp-ding-akkuschrauber-bosch-gsr-12v-15";
const KAMERA = "bsp-ding-digitalkamera-canon-eos-2000d";
const GRUENDE = ["#d9cfc0", "#c9d3d8", "#d5cbd6", "#cdd6c6", "#e0d2b8"];

/** Von allem etwas: ein Gegenstand mit vielen Fotos, mehrere mit einem, hoch und quer; die meisten bleiben ohne. */
const VORLAGEN: Vorlage[] = [
  bild(["gegenstand", SCHRAUBER], "schrauber", "akkuschrauber"),
  bild(["gegenstand", SCHRAUBER], "akku", "akku", { grund: "#c9d3d8" }, { titel: "Ersatzakku" }),
  ...Array.from({ length: 14 }, (_, i) =>
    bild(["gegenstand", SCHRAUBER], `ansicht-${i + 1}`, i % 4 === 3 ? "akku" : "akkuschrauber", { lage: i % 3 === 1 ? "hoch" : "quer", drehung: i * 23 - 60, nah: 0.8 + (i % 5) * 0.14, grund: GRUENDE[i % 5] }),
  ),
  { ort: ["gegenstand", SCHRAUBER], datei: "anleitung.pdf", titel: "Bedienungsanleitung", inhalt: () => schreibePdf("Bedienungsanleitung", ["Akku vor dem ersten Gebrauch vollständig laden.", "Drehrichtung nur im Stillstand umschalten.", "Zum Bohren den Stellring auf das Bohrersymbol drehen.", "", "Beispieldokument, ohne Gewähr."]) },
  { ort: ["exemplar", `${SCHRAUBER}-1`], datei: "rechnung.pdf", titel: "Rechnung Baumarkt", inhalt: () => schreibePdf("Rechnung", ["1 x Akkuschrauber mit zwei Akkus", "Betrag: 129,99 Euro", "", "Beispielrechnung, frei erfunden."]) },
  bild(["exemplar", `${SCHRAUBER}-1`], "kassenbon", "bon", { lage: "hoch", drehung: -4, grund: "#8f7f6c" }, { art: "RECHNUNG", titel: "Kassenbon" }),
  bild(["gegenstand", KAMERA], "kamera-vorn", "kamera"),
  bild(["gegenstand", KAMERA], "kamera-hochkant", "kamera", { lage: "hoch", drehung: 90, grund: "#c9d3d8" }),
  bild(["gegenstand", KAMERA], "kamera-nah", "kamera", { nah: 1.5, grund: "#d5cbd6" }, { titel: "Objektiv" }),
  bild(["gegenstand", "bsp-ding-hammer"], "hammer", "hammer", { lage: "hoch" }),
  bild(["gegenstand", "bsp-ding-tomaten-gehackt"], "tomaten", "dose", { lage: "hoch", grund: "#cdd6c6" }),
  bild(["gegenstand", "bsp-ding-led-lampe-e27-warmwei"], "lampe", "lampe", { grund: "#5d6470" }),
  bild(["gegenstand", "bsp-ding-christbaumkugeln-rot"], "kugeln", "kugeln", { grund: "#cdd6c6" }),
  bild(["gegenstand", "bsp-ding-koffer-gro"], "koffer", "koffer", { lage: "hoch", grund: "#e0d2b8" }),
  bild(["lagerort", "bsp-ort-regal1"], "schwerlastregal", "regal", { lage: "hoch", grund: "#cfd2d6" }),
  bild(["lagerort", "bsp-ort-weihnachten"], "kiste", "kiste"),
];

/** Hängt die Beispielbilder an. Feste Ids: Was schon da ist, bleibt samt Titel und Reihenfolge, Gelöschtes kommt wieder. */
export async function haengeBeispielbilderAn(akteur: Akteur): Promise<number> {
  for (const v of VORLAGEN) {
    const id = `bsp-anhang-${v.ort[1].replace(/^bsp-/, "")}-${v.datei.replace(/\..*/, "")}`;
    const alt = await db.anhang.findUnique({ where: { id }, select: { sha256: true } });
    if (alt && (await leseDatei(dateiPfad(alt.sha256)))) continue;
    // Datei weg, etwa nach dem Leeren des Datenordners: neu anlegen
    if (alt) await db.anhang.delete({ where: { id } });
    const { id: neueId, neu } = await legeAnhangAn(akteur, anhangOrt(...v.ort), { inhalt: await v.inhalt(), dateiname: v.datei, titel: v.titel, art: v.art });
    if (neu) await db.anhang.update({ where: { id: neueId }, data: { id } });
  }
  return VORLAGEN.length;
}
