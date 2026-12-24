"use server";

import type { AktionsErgebnis, WertErgebnis } from "@/components/formular/typen";
import { fuehreAus, fuehreAusMitWert } from "@/server/aktion";
import { aktualisiereLagerort, haengeLagerortUm, legeLagerortAn, loescheLagerort } from "@/server/dienste/lagerorte";
import { aktualisiereRaum, legeRaumAn, loescheRaum } from "@/server/dienste/raeume";

const text = (daten: FormData, name: string) => String(daten.get(name) ?? "");

export async function raumAnlegen(eingabe: { name: string; symbol?: string; standortId?: string }): Promise<WertErgebnis<{ id: string }>> {
  return fuehreAusMitWert((akteur) => legeRaumAn(akteur, eingabe));
}

export async function raumAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aktualisiereRaum(akteur, text(daten, "id"), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function raumLoeschen(id: string): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => loescheRaum(akteur, id));
}

export async function lagerortAnlegen(eingabe: { name: string; liegtIn: string; artId?: string }): Promise<WertErgebnis<{ id: string }>> {
  return fuehreAusMitWert((akteur) => legeLagerortAn(akteur, eingabe));
}

export async function lagerortAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aktualisiereLagerort(akteur, text(daten, "id"), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function lagerortUmhaengen(id: string, baseVersion: number, ziel: string): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => haengeLagerortUm(akteur, id, baseVersion, ziel));
}

export async function lagerortLoeschen(id: string): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => loescheLagerort(akteur, id));
}
