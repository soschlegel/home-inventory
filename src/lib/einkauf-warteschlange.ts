"use client";

// Einkaufsliste im Browser: hält die zuletzt geladene Liste und alles, was noch nicht beim Server angekommen ist. Die ausstehenden
// Änderungen stehen im localStorage, je Person getrennt, und überstehen Neuladen und Schließen des Browsers. Gesendet wird von jeder
// Seite aus (Rahmen), immer nur eine Anfrage zugleich; Doppelsendungen erkennt der Server an der Kennung.

import { useSyncExternalStore } from "react";
import { zeigeFehler } from "@/components/ui/rueckmeldung";
import { legeAuf, reiheEin, type Aenderung, type Einkaufsliste, type FreierEintrag, type HakenAenderung, type SendeErgebnis } from "./einkauf";
import { leseGespeichert, speichere } from "./zuletzt";

const ADRESSE = "/api/internal/shopping-list";
const GERAET = "einkauf-geraet";
const TAKT_MS = 20_000;
const FRIST_MS = 12_000;
const HOECHSTE_PAUSE_MS = 30_000;
/** Solange nach einer Berührung bleibt die Liste, wie sie ist. */
const RUHE_MS = 3000;
const JE_SENDUNG = 100;

export interface EinkaufsStand {
  liste: Einkaufsliste | null;
  /** so viele Änderungen sind noch nicht gesendet */
  ausstehend: number;
  /** „fehler“: Der letzte Versuch kam nicht durch; „verboten“: Die Rolle erlaubt kein Abhaken mehr */
  netz: "ok" | "fehler" | "abgemeldet" | "verboten";
}

type OhneZeit<T> = Omit<T, "kennung" | "stempel">;
const LEER: EinkaufsStand = { liste: null, ausstehend: 0, netz: "ok" };

let nutzer: string | null = null;
let vomServer: Einkaufsliste | null = null;
/** Über die Liste gelegt: Ausstehendes und schon Gesendetes, dessen Liste noch nicht übernommen ist */
let aufgelegt: Aenderung[] = [];
let ersatz: Einkaufsliste | null = null;
let netz: EinkaufsStand["netz"] = "ok";
let stand: EinkaufsStand = LEER;
/** Wie weit die Uhr des Servers vorgeht; bis zur ersten Antwort unbekannt */
let uhrVersatz: number | null = null;
let beruehrt = 0;
let fehlversuche = 0;
let laeuft: Promise<void> | null = null;
let abruf: AbortController | null = null;
let uhr = 0;
const beobachter = new Set<() => void>();

const speicherName = (id: string) => `einkauf-offen:${id}`;

function istAenderung(a: unknown): a is Aenderung {
  const x = a as Record<string, unknown> | null;
  if (typeof x?.kennung !== "string" || typeof x.stempel !== "number") return false;
  return x.art === "haken" ? typeof x.schluessel === "string" : x.art === "frei" && typeof x.id === "string" && typeof x.text === "string";
}

function leseOffene(): Aenderung[] {
  if (!nutzer) return [];
  try {
    const wert: unknown = JSON.parse(leseGespeichert(speicherName(nutzer)) ?? "[]");
    return Array.isArray(wert) ? wert.filter(istAenderung) : [];
  } catch {
    return [];
  }
}

/** Ausweg, wenn der Browser nichts speichern lässt (voll, privat): Dann gilt es bis zum Neuladen. */
let nurImSpeicher: Aenderung[] | null = null;
const offene = () => nurImSpeicher ?? leseOffene();

function schreibeOffene(offen: Aenderung[]) {
  const gespeichert = nutzer !== null && speichere(speicherName(nutzer), offen.length > 0 ? JSON.stringify(offen) : null);
  nurImSpeicher = gespeichert || offen.length === 0 ? null : offen;
}

function melde() {
  stand = { liste: vomServer && { ...vomServer, eintraege: legeAuf(vomServer.eintraege, aufgelegt) }, ausstehend: offene().length, netz };
  for (const rueckruf of beobachter) rueckruf();
}

/** So viele Änderungen sind in diesem Moment noch nicht gesendet. */
export const anzahlAusstehend = () => offene().length;

/** Zufällige Kennung; `crypto.randomUUID` gibt es ohne https nicht. */
export function neueKennung(): string {
  return [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

let letzteZeit = 0;
function stemple(): Pick<Aenderung, "kennung" | "stempel"> {
  let geraet = leseGespeichert(GERAET);
  if (!geraet) {
    geraet = neueKennung();
    speichere(GERAET, geraet);
  }
  // Streng steigend, auch wenn die Uhr des Geräts zurückgestellt wird.
  const bisher = offene().map((a) => Number(a.kennung.slice(a.kennung.lastIndexOf(".") + 1)));
  letzteZeit = Math.max(Date.now(), letzteZeit + 1, ...bisher.map((n) => n + 1));
  return { kennung: `${geraet}.${letzteZeit}`, stempel: letzteZeit };
}

/** Übernimmt eine Änderung sofort in die Ansicht und sendet sie, sobald es geht. */
export function aendere(aenderung: OhneZeit<HakenAenderung> | OhneZeit<FreierEintrag>): void {
  const neu = { ...aenderung, ...stemple() } as Aenderung;
  schreibeOffene(reiheEin(offene(), neu));
  aufgelegt = reiheEin(aufgelegt, neu);
  beruehrt = Date.now();
  melde();
  abruf?.abort();
  void gleicheAb();
}

/** Entfernt einen freien Eintrag, der noch gar nicht gesendet ist; false, wenn er schon beim Server steht. */
export function verwirfUngesendet(id: string): boolean {
  if (laeuft || !offene().some((a) => a.art === "frei" && a.id === id)) return false;
  const ohne = (liste: Aenderung[]) => liste.filter((a) => (a.art === "frei" ? a.id !== id : a.schluessel !== `frei:${id}`));
  schreibeOffene(ohne(offene()));
  aufgelegt = ohne(aufgelegt);
  melde();
  return true;
}

function beschaeftigt(): boolean {
  if (Date.now() - beruehrt < RUHE_MS) return true;
  return document.querySelector("dialog[open], [popover]:popover-open, [data-einkaufsliste] input:focus:not(:placeholder-shown)") !== null;
}

/** Setzt die neue Liste ein, aber nie unter dem Finger oder während einer Eingabe. */
function uebernimm() {
  if (!ersatz) return;
  if (vomServer && beschaeftigt()) {
    window.setTimeout(uebernimm, 1000);
    return;
  }
  vomServer = ersatz;
  ersatz = null;
  aufgelegt = offene();
  melde();
}

/** Liste von der Seite selbst, beim Öffnen und nach einer eigenen Aktion: gilt sofort, wenn es keine neuere gibt. */
export function setzeListe(liste: Einkaufsliste): void {
  const neueste = ersatz && ersatz.jetzt > liste.jetzt ? ersatz : liste;
  if (vomServer && vomServer.jetzt >= neueste.jetzt) return;
  vomServer = neueste;
  ersatz = null;
  aufgelegt = offene();
  melde();
}

async function frage(aenderungen: Aenderung[] | null): Promise<Response> {
  const frist = AbortSignal.timeout(FRIST_MS);
  if (!aenderungen) {
    abruf = new AbortController();
    try {
      return await fetch(ADRESSE, { signal: AbortSignal.any([abruf.signal, frist]) });
    } finally {
      abruf = null;
    }
  }
  const mitUhr = aenderungen.map((a) => ({ ...a, stempel: Math.max(0, a.stempel + (uhrVersatz ?? 0)) }));
  return fetch(ADRESSE, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(mitUhr), signal: frist });
}

/** Noch einmal senden hilft nicht, solange die Person nichts tut. */
class Abgewiesen extends Error {
  constructor(readonly grund: "abgemeldet" | "verboten") {
    super(grund);
  }
}

async function einmal(): Promise<void> {
  // Erst die Uhr des Servers kennen, sonst ließe sich eine verspätete Änderung nicht einordnen.
  const paket = uhrVersatz === null ? [] : offene().slice(0, JE_SENDUNG);
  const antwort = await frage(paket.length > 0 ? paket : null);
  if (antwort.status === 401) throw new Abgewiesen("abgemeldet");
  if (antwort.status === 403) throw new Abgewiesen("verboten");
  if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
  const inhalt = (await antwort.json()) as SendeErgebnis;
  const versatz = Date.parse(inhalt.liste.jetzt) - Date.now();
  // Die Antwort ist unterwegs gealtert: Der größte Wert ist der genaueste.
  uhrVersatz = uhrVersatz === null ? versatz : Math.max(uhrVersatz, versatz);
  const gesendet = new Set(paket.map((a) => a.kennung));
  if (gesendet.size > 0) schreibeOffene(offene().filter((a) => !gesendet.has(a.kennung)));
  ersatz = inhalt.liste;
  uebernimm();
  if (inhalt.verworfen?.length > 0) {
    const [erste, ...rest] = inhalt.verworfen;
    zeigeFehler(`Nicht übernommen: ${erste.name} ${erste.grund}${rest.length > 0 ? ` (und ${rest.length} weitere)` : ""}`);
  }
}

/** Sendet Ausstehendes und holt die Liste. Läuft schon ein Abgleich, zählt danach der neue Stand. */
export function gleicheAb(): Promise<void> {
  if (!nutzer) return Promise.resolve();
  laeuft ??= (async () => {
    window.clearTimeout(uhr);
    try {
      let noch = true;
      while (noch) {
        const ohneUhr = uhrVersatz === null;
        const abgebrochen = await einmal().then(
          () => false,
          (fehler: unknown) => {
            // Eine neue Änderung ging vor dem Abruf.
            if (fehler instanceof DOMException && fehler.name === "AbortError") return true;
            throw fehler;
          },
        );
        noch = offene().length > 0 || (abgebrochen && ohneUhr);
      }
      fehlversuche = 0;
      netz = "ok";
    } catch (fehler) {
      fehlversuche++;
      netz = fehler instanceof Abgewiesen ? fehler.grund : "fehler";
    } finally {
      laeuft = null;
      melde();
      plane();
    }
  })();
  return laeuft;
}

/** Nächster Versuch: bei Ausstehendem in wachsenden Abständen, sonst im ruhigen Takt, solange jemand zuschaut. */
function plane() {
  window.clearTimeout(uhr);
  if (netz === "abgemeldet" || netz === "verboten" || document.visibilityState !== "visible") return;
  const ausstehend = offene().length > 0;
  if (!ausstehend && beobachter.size === 0) return;
  const pause = fehlversuche > 0 ? Math.min(1000 * 2 ** fehlversuche, HOECHSTE_PAUSE_MS) : TAKT_MS;
  uhr = window.setTimeout(() => void gleicheAb(), pause);
}

/** Einmal im Rahmen der App: sendet, was von früher noch aussteht, und hält die Liste frisch. */
export function starteWarteschlange(nutzerId: string): () => void {
  if (nutzer !== nutzerId) {
    // Andere Person im selben Tab: nichts von der vorigen zeigen.
    vomServer = ersatz = null;
    nurImSpeicher = null;
  }
  nutzer = nutzerId;
  aufgelegt = offene();
  netz = "ok";
  fehlversuche = 0;
  const wieder = () => {
    if (document.visibilityState !== "visible" || (offene().length === 0 && beobachter.size === 0)) return;
    fehlversuche = 0;
    void gleicheAb();
  };
  window.addEventListener("online", wieder);
  document.addEventListener("visibilitychange", wieder);
  melde();
  wieder();
  return () => {
    window.removeEventListener("online", wieder);
    document.removeEventListener("visibilitychange", wieder);
    window.clearTimeout(uhr);
  };
}

/** Vor dem Abmelden: Ausstehendes noch senden, wenn es schnell geht, dann von diesem Gerät entfernen. */
export async function beendeWarteschlange(): Promise<void> {
  if (offene().length > 0) await Promise.race([gleicheAb(), new Promise((fertig) => window.setTimeout(fertig, 3000))]);
  schreibeOffene([]);
  aufgelegt = [];
  vomServer = ersatz = null;
  nutzer = null;
  window.clearTimeout(uhr);
}

/** Nach einer Berührung der Liste, die keine Änderung ist (Menü, Eingabe). */
export function ruhe(): void {
  beruehrt = Date.now();
}

function abonniere(rueckruf: () => void) {
  beobachter.add(rueckruf);
  if (beobachter.size === 1) plane();
  return () => {
    beobachter.delete(rueckruf);
  };
}

/** Liste samt noch nicht gesendeten Änderungen. */
export function useEinkaufsliste(): EinkaufsStand {
  return useSyncExternalStore(abonniere, () => stand, () => LEER);
}
