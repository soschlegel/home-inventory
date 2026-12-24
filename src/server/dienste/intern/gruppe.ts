import { EingabeFehler } from "@/server/access/fehler";
import type { Tx } from "@/server/db";

/**
 * In einer Gruppe mit Mindestbestand haben alle Gegenstände dieselbe Einheit, sonst wäre die Summe sinnlos. Nach dem Schreiben
 * prüfen, mit gesperrter Gruppe; `feld` bekommt die Meldung.
 */
export async function pruefeGruppenEinheit(tx: Tx, gruppeId: string, feld: string): Promise<void> {
  const gruppe = await tx.artikelgruppe.findUnique({ where: { id: gruppeId } });
  if (!gruppe?.mindestbestand) return;
  const einheiten = await tx.einheit.findMany({ where: { gegenstaende: { some: { gruppeId } } }, orderBy: { name: "asc" } });
  if (einheiten.length <= 1) return;
  throw new EingabeFehler({
    [feld]: `Mit Mindestbestand brauchen alle Gegenstände der Gruppe „${gruppe.name}“ dieselbe Einheit; hier wären es ${einheiten.map((e) => e.name).join(" und ")}.`,
  });
}
