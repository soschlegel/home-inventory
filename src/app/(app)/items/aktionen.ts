"use server";

import type { AktionsErgebnis, WertErgebnis } from "@/components/formular/typen";
import { anhangOrt } from "@/lib/anhang";
import { fuehreAus, fuehreAusMitWert } from "@/server/aktion";
import {
  aktualisiereExemplar, bucheAus, bucheMenge, holeZurueck, lagereUm, legeExemplarAn, loescheExemplar, nimmUmlagernZurueck, type Umlagerung,
} from "@/server/dienste/exemplare";
import { aktualisiereGegenstand, erfasseGegenstand, loescheGegenstand } from "@/server/dienste/gegenstaende";

const text = (daten: FormData, name: string) => String(daten.get(name) ?? "");

/** Neuer Gegenstand; steht `gegenstandId` dabei, ein weiteres Exemplar davon. `anhangOrt` sagt, wohin mit aufgenommene Fotos gehören. */
export async function erfassen(daten: FormData): Promise<WertErgebnis<{ id: string; anhangOrt: string }>> {
  return fuehreAusMitWert(async (akteur) => {
    const vorhanden = text(daten, "gegenstandId");
    const eingabe = Object.fromEntries(daten);
    if (!vorhanden) {
      const { id } = await erfasseGegenstand(akteur, eingabe);
      return { id, anhangOrt: anhangOrt("gegenstand", id) };
    }
    const { id } = await legeExemplarAn(akteur, vorhanden, eingabe);
    return { id: vorhanden, anhangOrt: anhangOrt("exemplar", id) };
  });
}

export async function gegenstandAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aktualisiereGegenstand(akteur, text(daten, "id"), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function gegenstandLoeschen(id: string, bestaetigteAnzahl: number): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => loescheGegenstand(akteur, id, bestaetigteAnzahl));
}

export async function exemplarAendern(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => aktualisiereExemplar(akteur, text(daten, "id"), daten.get("baseVersion"), Object.fromEntries(daten)));
}

export async function mengeBuchen(id: string, aenderung: string): Promise<WertErgebnis<{ menge: string }>> {
  return fuehreAusMitWert((akteur) => bucheMenge(akteur, id, aenderung));
}

export async function umlagern(id: string, baseVersion: number, eingabe: { ort: string; menge?: string }): Promise<WertErgebnis<Umlagerung>> {
  return fuehreAusMitWert((akteur) => lagereUm(akteur, id, baseVersion, eingabe));
}

export async function umlagernZuruecknehmen(umlagerung: Umlagerung): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => nimmUmlagernZurueck(akteur, umlagerung));
}

export async function ausbuchen(id: string, baseVersion: number): Promise<WertErgebnis<{ version: number }>> {
  return fuehreAusMitWert((akteur) => bucheAus(akteur, id, baseVersion));
}

export async function zurueckholen(id: string, baseVersion: number): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => holeZurueck(akteur, id, baseVersion));
}

export async function exemplarLoeschen(id: string): Promise<AktionsErgebnis> {
  return fuehreAus((akteur) => loescheExemplar(akteur, id));
}
