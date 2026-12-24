// Startseite und Suche.

import { alsTag, heuteInBerlin } from "@/lib/datum";
import type { EinheitName } from "@/lib/menge";
import type { OrtAnzeige, OrtEintrag } from "@/lib/ort";
import { passt, suchWoerter } from "@/lib/suchtext";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { listeGegenstaende } from "./gegenstaende";
import type { GegenstandKurz } from "./intern/bestand";
import { leseEinkaufsliste } from "./intern/einkaufsliste";
import { exemplarOrt, leseOrtAnzeigen, leseOrte } from "./intern/orte";

/** Einträge je Karte der Startseite; darüber steht, wie viele es insgesamt sind. */
const JE_KARTE = 5;

export interface VerliehenEintrag {
  exemplarId: string;
  gegenstandId: string;
  name: string;
  an: string;
  /** Kalendertage */
  seit: string;
  bis: string | null;
  ueberfaellig: boolean;
}

/** Offene Verleihe, die frühesten geplanten Rückgaben zuerst. */
async function leseVerliehen(heute: string): Promise<{ eintraege: VerliehenEintrag[]; gesamt: number }> {
  const where = { zurueckAm: null, exemplar: { ausgebuchtAm: null } };
  const [verleihe, gesamt] = await Promise.all([
    db.verleih.findMany({
      where,
      orderBy: [{ rueckgabeGeplant: { sort: "asc", nulls: "last" } }, { verliehenAm: "asc" }],
      take: JE_KARTE,
      include: { exemplar: { select: { gegenstand: { select: { id: true, name: true } } } } },
    }),
    db.verleih.count({ where }),
  ]);
  return {
    gesamt,
    eintraege: verleihe.map((v) => {
      const bis = v.rueckgabeGeplant ? alsTag(v.rueckgabeGeplant) : null;
      const { id, name } = v.exemplar.gegenstand;
      return { exemplarId: v.exemplarId, gegenstandId: id, name, an: v.an, seit: alsTag(v.verliehenAm), bis, ueberfaellig: bis !== null && bis < heute };
    }),
  };
}

/** Alles für die Startseite. */
export async function ladeStart(akteur: Akteur) {
  verlangeLesen(akteur);
  const heute = heuteInBerlin();
  const [ablauf, neu, liste, verliehen, raeume] = await Promise.all([
    listeGegenstaende(akteur, { hinweis: "ablauf", sortierung: "ablauf", jeSeite: JE_KARTE }),
    listeGegenstaende(akteur, { sortierung: "neu", jeSeite: JE_KARTE }),
    leseEinkaufsliste(db),
    leseVerliehen(heute),
    db.raum.count(),
  ]);
  const einkaufen = liste.eintraege.filter((e) => !e.haken);
  return {
    heute,
    raeume,
    ablauf,
    neu,
    /** offene Einträge der Einkaufsliste */
    einkaufen: { eintraege: einkaufen.slice(0, JE_KARTE), gesamt: einkaufen.length },
    verliehen,
  };
}

export interface SuchErgebnis {
  eintraege: GegenstandKurz[];
  /** Zahl aller passenden Gegenstände; gezeigt werden nur die besten */
  gesamt: number;
  /** Räume und Lagerorte, deren eigener Name passt; auch hier nur die ersten von `orteGesamt` */
  orte: OrtEintrag[];
  orteGesamt: number;
}

const TREFFER = 8;
const ORT_TREFFER = 3;

/** Treffer beim Tippen: Gegenstände mit Menge und Ort, dazu Orte. */
export async function suche(akteur: Akteur, eingabe: string): Promise<SuchErgebnis> {
  verlangeLesen(akteur);
  const woerter = suchWoerter(eingabe);
  if (woerter.length === 0) return { eintraege: [], gesamt: 0, orte: [], orteGesamt: 0 };
  const [treffer, orte] = await Promise.all([listeGegenstaende(akteur, { suche: eingabe, jeSeite: TREFFER }), leseOrte(db)]);
  // Alle Wörter im Pfad, mindestens eins im Namen selbst: „keller regal“ meint das Regal, nicht alles im Keller.
  const passende = orte.filter((o) => passt(o.pfad.join(" "), woerter) && woerter.some((w) => passt(o.name, [w])));
  return { eintraege: treffer.eintraege, gesamt: treffer.gesamt, orte: passende.slice(0, ORT_TREFFER), orteGesamt: passende.length };
}

export interface AblegbaresExemplar {
  id: string;
  version: number;
  name: string;
  menge: string;
  einheit: EinheitName;
  teilbar: boolean;
  ort: OrtAnzeige;
}

/** Exemplare, die sich umlagern lassen, zu einer Suche: für „Hier ablegen“. `gesamt` zählt die passenden Gegenstände. */
export async function sucheAblegbare(akteur: Akteur, eingabe: string): Promise<{ eintraege: AblegbaresExemplar[]; gesamt: number; gezeigt: number }> {
  verlangeLesen(akteur);
  if (suchWoerter(eingabe).length === 0) return { eintraege: [], gesamt: 0, gezeigt: 0 };
  const treffer = await listeGegenstaende(akteur, { suche: eingabe, jeSeite: TREFFER });
  const ids = treffer.eintraege.map((g) => g.id);
  const exemplare = await db.exemplar.findMany({
    where: { gegenstandId: { in: ids }, ausgebuchtAm: null, verleihe: { none: { zurueckAm: null } } },
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
    include: { gegenstand: { select: { name: true, einheit: { select: { name: true, mehrzahl: true } } } } },
  });
  const anzeige = await leseOrtAnzeigen(db, exemplare);
  const eintraege = exemplare
    .sort((a, b) => ids.indexOf(a.gegenstandId) - ids.indexOf(b.gegenstandId))
    .map((e) => ({
      id: e.id,
      version: e.version,
      name: e.gegenstand.name,
      menge: e.menge.toFixed(),
      einheit: e.gegenstand.einheit,
      teilbar: !e.seriennummer,
      ort: anzeige(exemplarOrt(e)),
    }));
  return { eintraege, gesamt: treffer.gesamt, gezeigt: ids.length };
}
