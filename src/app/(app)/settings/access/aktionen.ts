"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { fuehreAus } from "@/server/aktion";
import { aendereRolle, entzieheZugang, gibFrei } from "@/server/dienste/zugang";

const id = (daten: FormData) => String(daten.get("id") ?? "");

export async function adresseFreigeben(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => gibFrei(akteur, Object.fromEntries(daten)));
}

export async function rolleAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aendereRolle(akteur, id(daten), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function zugangEntziehen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => entzieheZugang(akteur, id(daten)));
}
