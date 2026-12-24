// Dateiablage im Datenordner, inhaltsadressiert: files/<erste 2 Zeichen>/<sha256>, dazu vorschau/<erste 2 Zeichen>/<sha256>-<kante>.webp
// und tmp/ für angefangene Dateien. Pfade entstehen nur aus einem geprüften Hash. Wann etwas gelöscht werden darf, entscheidet
// src/server/dienste/intern/dateien.ts; hier geht es nur um das Dateisystem. Ohne sharp, weil auch der Worker aufräumt.

import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { VORSCHAU_KANTEN, type VorschauKante } from "@/lib/anhang";
import { datenOrdner } from "./umgebung";

export function sha256(inhalt: Uint8Array): string {
  return createHash("sha256").update(inhalt).digest("hex");
}

function pfad(ordner: "files" | "vorschau", hash: string, endung = ""): string {
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("Ungültiger Hash für die Dateiablage.");
  return join(datenOrdner(), ordner, hash.slice(0, 2), `${hash}${endung}`);
}

export const dateiPfad = (hash: string) => pfad("files", hash);
export const vorschauPfad = (hash: string, kante: VorschauKante) => pfad("vorschau", hash, `-${kante}.webp`);

/** Schreibt vollständig in eine vorläufige Datei im selben Datenordner; danach `uebernimm` oder `verwirf`. */
export async function schreibeVorlaeufig(inhalt: Uint8Array): Promise<string> {
  const ziel = join(datenOrdner(), "tmp", randomUUID());
  await mkdir(dirname(ziel), { recursive: true });
  const datei = await open(ziel, "wx");
  try {
    await datei.writeFile(inhalt);
    await datei.sync();
  } finally {
    await datei.close();
  }
  return ziel;
}

export async function verwirf(vorlaeufig: string): Promise<void> {
  await rm(vorlaeufig, { force: true });
}

const groesse = (datei: string) => stat(datei).then((s) => s.size, () => null);

/** Macht aus der vorläufigen Datei die endgültige; liegt dort schon dasselbe, bleibt es liegen. Nur mit gesperrtem Inhalt. */
export async function uebernimm(vorlaeufig: string, ziel: string): Promise<void> {
  const vorhanden = await groesse(ziel);
  if (vorhanden !== null && vorhanden === (await groesse(vorlaeufig))) return;
  await mkdir(dirname(ziel), { recursive: true });
  await rename(vorlaeufig, ziel);
}

/** Inhalt oder null, wenn es die Datei nicht gibt. */
export async function leseDatei(datei: string): Promise<Buffer<ArrayBuffer> | null> {
  try {
    return await readFile(datei);
  } catch (fehler) {
    if ((fehler as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw fehler;
  }
}

/** Entfernt eine Datei samt Vorschaubildern. Nur mit gesperrtem Inhalt. */
export async function entferneDatei(hash: string): Promise<void> {
  await Promise.all([dateiPfad(hash), ...VORSCHAU_KANTEN.map((k) => vorschauPfad(hash, k))].map((p) => rm(p, { force: true })));
}

async function dateienIn(ordner: string): Promise<{ pfad: string; name: string }[]> {
  const eintraege = await readdir(join(datenOrdner(), ordner), { recursive: true, withFileTypes: true }).catch((fehler: NodeJS.ErrnoException) => {
    if (fehler.code === "ENOENT") return [];
    throw fehler;
  });
  return eintraege.filter((e) => e.isFile()).map((e) => ({ pfad: join(e.parentPath, e.name), name: e.name }));
}

const aelterAls = (datei: string, grenze: Date) => stat(datei).then((s) => s.mtime < grenze, () => false);

/** Hashes aller Dateien und Vorschaubilder, die vor `grenze` entstanden sind. */
export async function alteHashes(grenze: Date): Promise<string[]> {
  const hashes = new Set<string>();
  for (const { pfad, name } of [...(await dateienIn("files")), ...(await dateienIn("vorschau"))]) {
    const hash = /^([0-9a-f]{64})(-\d+\.webp)?$/.exec(name)?.[1];
    if (hash && (await aelterAls(pfad, grenze))) hashes.add(hash);
  }
  return [...hashes];
}

/** Löscht vorläufige Dateien, die ein Abbruch vor `grenze` hinterlassen hat. */
export async function raeumeVorlaeufige(grenze: Date): Promise<void> {
  for (const { pfad } of await dateienIn("tmp")) if (await aelterAls(pfad, grenze)) await verwirf(pfad);
}
