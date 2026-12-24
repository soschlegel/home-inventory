"use server";

import type { AktionsErgebnis, WertErgebnis } from "@/components/formular/typen";
import { fuehreAus, fuehreAusMitWert } from "@/server/aktion";
import { bucheEinkauf, nimmEinkaufZurueck, pruefeEinkauf, speichereEinkauf, starteEinkauf, verwirfEinkauf, type EinkaufZeile } from "@/server/dienste/einkaeufe";
import { nimmVonListe, setzeAufListe } from "@/server/dienste/einkaufsliste";
import { legeGegenstandAn } from "@/server/dienste/gegenstaende";
import { setzeGeschaefte } from "@/server/dienste/geschaefte";

export async function aufListeSetzen(schluessel: string, eingabe: { menge?: string | null; geschaeftId?: string | null } = {}): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => setzeAufListe(akteur, schluessel, eingabe));
}

export async function vonListeNehmen(schluessel: string): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => nimmVonListe(akteur, schluessel));
}

export async function geschaefteSetzen(gegenstandId: string, geschaeftIds: string[]): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => setzeGeschaefte(akteur, gegenstandId, geschaeftIds));
}

export async function einkaufStarten(geschaeftId: string | null, alle = false): Promise<WertErgebnis<{ id: string }>> {
  return fuehreAusMitWert((akteur) => starteEinkauf(akteur, geschaeftId, alle));
}

/** Zeile zu einem vorhandenen Gegenstand, mit seinem üblichen Ort. */
export async function warePruefen(gegenstandId: string): Promise<WertErgebnis<EinkaufZeile>> {
  return fuehreAusMitWert(async (akteur) => (await pruefeEinkauf(akteur, { zeilen: [{ gegenstandId, menge: "1" }] }))[0], true);
}

/** Unbekannte Ware als neuen Gegenstand anlegen; Bestand bekommt er erst mit dem Einbuchen. */
export async function wareAnlegen(eingabe: Record<string, unknown>): Promise<WertErgebnis<EinkaufZeile>> {
  return fuehreAusMitWert(async (akteur) => {
    const { id } = await legeGegenstandAn(akteur, eingabe);
    return (await pruefeEinkauf(akteur, { zeilen: [{ gegenstandId: id, menge: "1" }] }))[0];
  }, true);
}

export async function einkaufSpeichern(id: string, baseVersion: number, eingabe: unknown): Promise<WertErgebnis<{ version: number }>> {
  return fuehreAusMitWert((akteur) => speichereEinkauf(akteur, id, baseVersion, eingabe), true);
}

export async function einkaufBuchen(id: string, baseVersion: number, eingabe: unknown): Promise<WertErgebnis<{ id: string; waren: number }>> {
  return fuehreAusMitWert((akteur) => bucheEinkauf(akteur, id, baseVersion, eingabe));
}

export async function einkaufZuruecknehmen(id: string): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => nimmEinkaufZurueck(akteur, id));
}

export async function einkaufVerwerfen(id: string): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => verwirfEinkauf(akteur, id));
}
