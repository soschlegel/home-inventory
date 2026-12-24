// Gemeinsamer Ablauf der Server Actions: Akteur laden, Dienst aufrufen, Fehler in ein Ergebnis für das Formular umsetzen,
// nach Erfolg die Seiten neu laden. Rechte prüfen die Dienste selbst.

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import type { AktionsErgebnis, WertErgebnis } from "@/components/formular/typen";
import { verlangeAkteur } from "@/server/access/akteur";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, ZugriffsFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";

/** Ruft einen Dienst mit dem Akteur dieser Anfrage auf und liefert das Ergebnis fürs Formular. */
export async function fuehreAus(dienst: (akteur: Akteur) => Promise<unknown>): Promise<AktionsErgebnis> {
  const ergebnis = await fuehreAusMitWert(dienst);
  return ergebnis.status === "ok" ? { status: "ok" } : ergebnis;
}

/**
 * Wie `fuehreAus`, gibt aber zurück, was der Dienst liefert. Nur für Dienste, deren Ergebnis der Browser sehen darf. `still`: Seiten
 * nicht neu laden, etwa beim Zwischenspeichern während der Eingabe.
 */
export async function fuehreAusMitWert<T>(dienst: (akteur: Akteur) => Promise<T>, still = false): Promise<WertErgebnis<T>> {
  try {
    const wert = await dienst(await verlangeAkteur());
    if (!still) revalidatePath("/", "layout");
    return { status: "ok", wert };
  } catch (fehler) {
    if (fehler instanceof EingabeFehler) {
      const { baseVersion, ...feldFehler } = fehler.feldFehler;
      return { status: "fehler", meldung: baseVersion ?? fehler.message, feldFehler };
    }
    if (fehler instanceof KonfliktFehler) {
      // Seite neu laden: Das offene Formular bekommt so die neue Version, eigene Eingaben bleiben stehen.
      revalidatePath("/", "layout");
      return { status: "fehler", meldung: "Wurde inzwischen geändert. Bitte prüfen und noch einmal versuchen." };
    }
    if (fehler instanceof ZugriffsFehler) return { status: "fehler", meldung: fehler.message };
    console.error(fehler);
    return { status: "fehler", meldung: "Das hat nicht geklappt. Bitte erneut versuchen." };
  }
}

/** Für Seiten: Unbekannte Ids führen zur Seite „Nicht gefunden“. */
export async function oder404<T>(laden: Promise<T>): Promise<T> {
  try {
    return await laden;
  } catch (fehler) {
    if (fehler instanceof NichtGefundenFehler) notFound();
    throw fehler;
  }
}
