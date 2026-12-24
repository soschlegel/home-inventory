// Verbindet Anhänge und Dateien: Eine Datei bleibt genau so lange, wie ein Anhang auf sie zeigt.
//
// Je Inhalt gibt es eine Sperre. Wer hochlädt, hält sie vom Ablegen der Datei bis zum Commit des Anhangs; wer aufräumt, zählt und
// löscht unter ihr. So kann keine Datei verschwinden, die gerade wieder gebraucht wird.

import { db, type Tx } from "@/server/db";
import { alteHashes, entferneDatei, raeumeVorlaeufige } from "@/server/speicher";
import { transaktion } from "./transaktion";

/** Kennung der Sperren für Inhalte; der zweite Schlüssel ist der Hash. Eigener Zahlenraum neben der Sperre der Orte. */
const INHALT = 20261225;
/** So lange bleiben Dateien ohne Anhang mindestens liegen, bevor die Wartung sie entfernt. */
const SCHONFRIST_MS = 24 * 60 * 60 * 1000;

/** Sperrt einen Inhalt bis zum Ende der Transaktion. Als letzte Sperre nehmen und nie zwei davon. */
export async function sperreInhalt(tx: Tx, hash: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${INHALT}::int, hashtext(${hash}))`;
}

/**
 * Entfernt Dateien, auf die kein Anhang mehr zeigt. Nach dem Commit aufrufen, der die Anhänge gelöscht hat. Wirft nicht: Der
 * Eintrag ist schon weg, und was liegen bleibt, holt die tägliche Wartung.
 */
export async function raeumeDateien(hashes: string[]): Promise<void> {
  for (const hash of new Set(hashes)) {
    try {
      await transaktion(async (tx) => {
        await sperreInhalt(tx, hash);
        if ((await tx.anhang.count({ where: { sha256: hash } })) === 0) await entferneDatei(hash);
      });
    } catch (fehler) {
      console.error(`Datei ${hash} ließ sich nicht aufräumen:`, fehler instanceof Error ? fehler.message : fehler);
    }
  }
}

/** Teil der täglichen Wartung: Reste abgebrochener Vorgänge entfernen. */
export async function raeumeVerwaiste(jetzt = new Date()): Promise<void> {
  const grenze = new Date(jetzt.getTime() - SCHONFRIST_MS);
  await raeumeVorlaeufige(grenze);
  const hashes = await alteHashes(grenze);
  for (let i = 0; i < hashes.length; i += 1000) {
    const teil = hashes.slice(i, i + 1000);
    const benutzt = new Set((await db.anhang.findMany({ where: { sha256: { in: teil } }, distinct: ["sha256"], select: { sha256: true } })).map((a) => a.sha256));
    await raeumeDateien(teil.filter((h) => !benutzt.has(h)));
  }
}
