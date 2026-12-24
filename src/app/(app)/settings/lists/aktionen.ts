"use server";

import type { AktionsErgebnis, WertErgebnis } from "@/components/formular/typen";
import { fuehreAus, fuehreAusMitWert } from "@/server/aktion";
import { aktualisiereGeschaeft, legeGeschaeftAn, loescheGeschaeft } from "@/server/dienste/geschaefte";
import {
  aktualisiereArt, aktualisiereEinheit, aktualisiereGruppe, legeArtAn, legeGruppenZusammen, legeEinheitAn, legeGruppeAn, loescheArt, loescheEinheit, loescheGruppe,
} from "@/server/dienste/listen";
import { aktualisiereStandort, legeStandortAn, loescheStandort } from "@/server/dienste/standorte";

const id = (daten: FormData) => String(daten.get("id") ?? "");

export async function standortAnlegen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => legeStandortAn(akteur, Object.fromEntries(daten)));
}

export async function standortAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aktualisiereStandort(akteur, id(daten), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function standortLoeschen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => loescheStandort(akteur, id(daten)));
}

export async function einheitAnlegen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => legeEinheitAn(akteur, Object.fromEntries(daten)));
}

export async function einheitAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aktualisiereEinheit(akteur, id(daten), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function einheitLoeschen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => loescheEinheit(akteur, id(daten)));
}

export async function artAnlegen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => legeArtAn(akteur, Object.fromEntries(daten)));
}

export async function artAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aktualisiereArt(akteur, id(daten), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function artLoeschen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => loescheArt(akteur, id(daten)));
}

export async function gruppeAnlegen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => legeGruppeAn(akteur, Object.fromEntries(daten)));
}

export async function gruppeAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aktualisiereGruppe(akteur, id(daten), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function gruppeLoeschen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => loescheGruppe(akteur, id(daten)));
}

export async function gruppenZusammenlegen(id: string, inId: string): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => legeGruppenZusammen(akteur, id, inId));
}

export async function geschaeftAnlegen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => legeGeschaeftAn(akteur, Object.fromEntries(daten)));
}

export async function geschaeftAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aktualisiereGeschaeft(akteur, id(daten), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function geschaeftLoeschen(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => loescheGeschaeft(akteur, id(daten)));
}

/** Aus einem Auswahlfeld heraus, nur mit Namen. */
export async function gruppeAnlegenSchnell(name: string): Promise<WertErgebnis<{ id: string }>> {
  return fuehreAusMitWert((akteur) => legeGruppeAn(akteur, { name }));
}

export async function geschaeftAnlegenSchnell(name: string): Promise<WertErgebnis<{ id: string }>> {
  return fuehreAusMitWert((akteur) => legeGeschaeftAn(akteur, { name }));
}
