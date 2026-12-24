"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { fuehreAus } from "@/server/aktion";
import { aktualisiereAnhang, loescheAnhang, setzeHauptfoto, sortiereAnhaenge } from "@/server/dienste/anhaenge";

export async function anhangAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aktualisiereAnhang(akteur, String(daten.get("id") ?? ""), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function anhangLoeschen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => loescheAnhang(akteur, String(daten.get("id") ?? "")));
}

export async function hauptfotoSetzen(id: string): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => setzeHauptfoto(akteur, id));
}

export async function anhaengeSortieren(ort: string, ids: string[]): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => sortiereAnhaenge(akteur, ort, ids));
}
