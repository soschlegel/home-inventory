import type { Prisma } from "@/generated/prisma/client";
import type { AnhangAnzeige, AnhangOrt } from "@/lib/anhang";
import { NichtGefundenFehler } from "@/server/access/fehler";
import type { Tx } from "@/server/db";
import { sperreOrte, sperreZeile } from "./transaktion";

const TABELLE = { gegenstand: "Gegenstand", exemplar: "Exemplar", lagerort: "Lagerort" } as const;
export const objektArt = (ort: AnhangOrt) => TABELLE[ort.art];

/** Bedingung bzw. Spalte für die Anhänge eines Orts */
export function anOrt({ art, id }: AnhangOrt): { gegenstandId: string } | { exemplarId: string } | { lagerortId: string } {
  if (art === "gegenstand") return { gegenstandId: id };
  return art === "exemplar" ? { exemplarId: id } : { lagerortId: id };
}

/** Zum Einbinden in `include` und `select`: Anhänge in ihrer Reihenfolge, das Hauptfoto zuerst. */
export const ANHAENGE = {
  orderBy: [{ hauptfoto: "desc" }, { reihenfolge: "asc" }, { id: "asc" }],
  select: { id: true, version: true, art: true, titel: true, dateiname: true, mimeTyp: true, groesse: true, hauptfoto: true },
} satisfies Prisma.Gegenstand$anhaengeArgs & { select: Record<keyof AnhangAnzeige, true> };

/** Zum Einbinden: nur das Hauptfoto, für Listen */
export const HAUPTFOTO = { where: { hauptfoto: true }, select: { id: true } } satisfies Prisma.Gegenstand$anhaengeArgs;

/** Sperrt, woran Anhänge hängen: Alles, was dessen Anhänge ändert, läuft dadurch nacheinander. */
export async function sperreAnhangOrt(tx: Tx, ort: AnhangOrt): Promise<void> {
  // Löschen von Gegenständen und Lagerorten nimmt dieselbe Sperre allein und kennt so alle Dateien, die es aufräumen muss.
  await sperreOrte(tx, "benutzen");
  if (await sperreZeile(tx, objektArt(ort), ort.id)) return;
  throw new NichtGefundenFehler(`${{ gegenstand: "Diesen Gegenstand", exemplar: "Dieses Exemplar", lagerort: "Diesen Ort" }[ort.art]} gibt es nicht mehr.`);
}

/** Gibt es Fotos, ist genau eines das Hauptfoto: Fehlt es, rückt das erste nach. Nur mit gesperrtem Ort. */
export async function sichereHauptfoto(tx: Tx, ort: AnhangOrt): Promise<void> {
  if (await tx.anhang.findFirst({ where: { ...anOrt(ort), hauptfoto: true }, select: { id: true } })) return;
  const erstes = await tx.anhang.findFirst({ where: { ...anOrt(ort), art: "FOTO" }, orderBy: ANHAENGE.orderBy, select: { id: true } });
  if (erstes) await tx.anhang.update({ where: { id: erstes.id }, data: { hauptfoto: true } });
}
