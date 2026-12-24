"use client";

// Warteschlange der Uploads dieses Tabs. Sie lebt außerhalb der Seiten: Wer weiterklickt oder gleich den nächsten Gegenstand erfasst,
// bricht nichts ab. Nacheinander, damit die Fotos in der gewählten Reihenfolge ankommen und das erste das Hauptfoto wird.

import { useSyncExternalStore } from "react";
import { zeigeFehler, zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { MAX_DATEI, MAX_JE_VORGANG, zeigeGroesse } from "./anhang";
import { verkleinereFoto } from "./foto-verkleinern";

export interface Auftrag {
  nr: number;
  /** „gegenstand:<id>“ usw. */
  ort: string;
  /** Name des Gegenstands oder Orts, für die Anzeige auf anderen Seiten */
  ortName: string;
  /** bei den Fotos hinzugefügt: Dort steht dann auch der Fortschritt, am Handy läge der andere Bereich außer Sicht */
  beiFotos: boolean;
  datei: File;
  stand: "wartet" | "laeuft" | "fertig" | "fehler";
  /** 0 bis 1 */
  fortschritt: number;
  /** Grund bei `fehler` */
  meldung: string | null;
  /** Die Datei selbst ist in Ordnung, nur die Verbindung nicht: Beim Verlassen der Seite ginge etwas verloren. */
  verbindung: boolean;
}

/** Ohne jeden Fortschritt gilt die Verbindung nach dieser Zeit als abgebrochen. */
const STILLSTAND_MS = 90_000;

let auftraege: readonly Auftrag[] = [];
let letzteNr = 0;
let anfrage: XMLHttpRequest | null = null;
let beschaeftigt = false;
/** Orte, deren Anhänge gerade auf der Seite stehen und ihre Uploads selbst zeigen, mit der Zahl der Anzeigen */
let sichtbar: ReadonlyMap<string, number> = new Map();
const hoerer = new Set<() => void>();

function melde() {
  for (const h of hoerer) h();
}

function warne(e: BeforeUnloadEvent) {
  e.preventDefault();
}

function setze(neu: readonly Auftrag[]) {
  auftraege = neu;
  const offen = neu.some((a) => a.stand === "wartet" || a.stand === "laeuft" || (a.stand === "fehler" && a.verbindung));
  if (offen) window.addEventListener("beforeunload", warne);
  else window.removeEventListener("beforeunload", warne);
  melde();
}

function aendere(nr: number, teil: Partial<Auftrag>) {
  setze(auftraege.map((a) => (a.nr === nr ? { ...a, ...teil } : a)));
}

/** Stellt Dateien in die Warteschlange; mehr als erlaubt auf einmal werden nicht genommen, sondern gemeldet. */
export function ladeHoch(ort: string, ortName: string, dateien: File[], beiFotos = false): void {
  if (dateien.length === 0) return;
  if (dateien.length > MAX_JE_VORGANG) zeigeFehler(`Höchstens ${MAX_JE_VORGANG} Dateien auf einmal: Die ersten ${MAX_JE_VORGANG} werden hochgeladen.`);
  const neue = dateien.slice(0, MAX_JE_VORGANG).map((datei): Auftrag => ({ nr: ++letzteNr, ort, ortName, beiFotos, datei, stand: "wartet", fortschritt: 0, meldung: null, verbindung: false }));
  setze([...auftraege, ...neue]);
  void arbeite();
}

export function versucheErneut(nr: number): void {
  aendere(nr, { stand: "wartet", fortschritt: 0, meldung: null, verbindung: false });
  void arbeite();
}

/** Nimmt Aufträge heraus; ein laufender wird abgebrochen. */
export function entferne(nummern: number[]): void {
  const laufend = auftraege.find((a) => a.stand === "laeuft" && nummern.includes(a.nr));
  setze(auftraege.filter((a) => !nummern.includes(a.nr)));
  if (laufend) anfrage?.abort();
}

class Abgelehnt extends Error {}

function sende(auftrag: Auftrag, datei: File): Promise<{ neu: boolean }> {
  return new Promise((fertig, scheitern) => {
    const x = new XMLHttpRequest();
    anfrage = x;
    let uhr = 0;
    const lebt = () => {
      window.clearTimeout(uhr);
      uhr = window.setTimeout(() => x.abort(), STILLSTAND_MS);
    };
    const abgebrochen = () => scheitern(new Error("Keine Verbindung zum Server."));
    x.open("POST", `/api/internal/attachments?target=${encodeURIComponent(auftrag.ort)}`);
    x.setRequestHeader("Content-Type", "application/octet-stream");
    x.setRequestHeader("X-Dateiname", encodeURIComponent(datei.name));
    x.responseType = "json";
    x.upload.onprogress = (e) => {
      lebt();
      // Der Rest gehört der Verarbeitung auf dem Server.
      if (e.lengthComputable) aendere(auftrag.nr, { fortschritt: (e.loaded / e.total) * 0.95 });
    };
    x.onload = () => {
      const antwort = x.response as { neu?: boolean; fehler?: string } | null;
      if (x.status === 200 && antwort) fertig({ neu: antwort.neu !== false });
      else if (x.status === 401) scheitern(new Error("Die Sitzung ist abgelaufen. Bitte in einem neuen Tab anmelden und dann erneut versuchen."));
      else if (x.status >= 500 || !antwort?.fehler) scheitern(new Error("Der Server hat gerade ein Problem."));
      else scheitern(new Abgelehnt(antwort.fehler));
    };
    x.onerror = abgebrochen;
    x.onabort = abgebrochen;
    x.onloadend = () => window.clearTimeout(uhr);
    lebt();
    x.send(datei);
  });
}

async function arbeite(): Promise<void> {
  if (beschaeftigt) return;
  beschaeftigt = true;
  try {
    for (;;) {
      const auftrag = auftraege.find((a) => a.stand === "wartet");
      if (!auftrag) return;
      aendere(auftrag.nr, { stand: "laeuft" });
      try {
        const datei = await verkleinereFoto(auftrag.datei);
        if (datei.size > MAX_DATEI) throw new Abgelehnt(`Die Datei ist größer als ${zeigeGroesse(MAX_DATEI)}.`);
        // Während des Verkleinerns herausgenommen
        if (!auftraege.some((a) => a.nr === auftrag.nr)) continue;
        const { neu } = await sende(auftrag, datei);
        if (!neu) zeigeRueckmeldung(`„${auftrag.datei.name}“ ist hier schon vorhanden.`);
        aendere(auftrag.nr, { stand: "fertig", fortschritt: 1 });
      } catch (fehler) {
        aendere(auftrag.nr, { stand: "fehler", meldung: fehler instanceof Error ? fehler.message : "Das hat nicht geklappt.", verbindung: !(fehler instanceof Abgelehnt) });
      } finally {
        anfrage = null;
      }
    }
  } finally {
    beschaeftigt = false;
  }
}

function abonniere(rueckruf: () => void) {
  hoerer.add(rueckruf);
  return () => {
    hoerer.delete(rueckruf);
  };
}

const KEINE: readonly Auftrag[] = [];
const KEIN_ORT: ReadonlyMap<string, number> = new Map();

export function useAuftraege(): readonly Auftrag[] {
  return useSyncExternalStore(abonniere, () => auftraege, () => KEINE);
}

export function useSichtbareOrte(): ReadonlyMap<string, number> {
  return useSyncExternalStore(abonniere, () => sichtbar, () => KEIN_ORT);
}

/** Für die Anzeige der Anhänge eines Orts: Solange sie dasteht, zeigt sie dessen Uploads selbst. */
export function zeigeOrtSelbst(ort: string): () => void {
  const zaehle = (um: number) => {
    const neu = new Map(sichtbar);
    const anzahl = (neu.get(ort) ?? 0) + um;
    if (anzahl > 0) neu.set(ort, anzahl);
    else neu.delete(ort);
    sichtbar = neu;
    melde();
  };
  zaehle(1);
  return () => zaehle(-1);
}
