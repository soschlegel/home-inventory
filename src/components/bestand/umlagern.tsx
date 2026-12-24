"use client";

import { ArrowRightLeft } from "lucide-react";
import { useState, useTransition } from "react";
import { umlagern, umlagernZuruecknehmen } from "@/app/(app)/items/aktionen";
import { Button, type ButtonVariante } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";
import { zeigeFehler, zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { merkeOrt } from "@/lib/letzte-orte";
import { leseMenge, mengeFuerEingabe, vergleiche, zeigeMenge, type EinheitName } from "@/lib/menge";
import { MengenFeld } from "./mengen-feld";
import { OrtWahl } from "./ort-wahl";

export interface UmlagerbaresExemplar {
  id: string;
  version: number;
  menge: string;
  /** false mit Seriennummer: nur als Ganzes */
  teilbar: boolean;
  /** Schlüssel des jetzigen Orts */
  ort: string;
}

/** Lagert um und meldet das Ergebnis mit „Rückgängig“; liefert eine Fehlermeldung oder null. */
export async function fuehreUmlagernAus(exemplar: UmlagerbaresExemplar, einheit: EinheitName, ziel: string, zielName: string, menge?: string): Promise<string | null> {
  const ergebnis = await umlagern(exemplar.id, exemplar.version, { ort: ziel, menge });
  if (ergebnis.status === "fehler") return ergebnis.meldung;
  merkeOrt(ziel);
  const { wert } = ergebnis;
  zeigeRueckmeldung(`${zeigeMenge(menge ?? exemplar.menge, einheit)}: ${ziel ? `jetzt ${ziel.startsWith("person:") ? zielName : `in „${zielName}“`}` : "ohne Ort"}`, {
    text: "Rückgängig",
    ausfuehren: async () => {
      const zurueck = await umlagernZuruecknehmen(wert);
      if (zurueck.status === "fehler") zeigeFehler(zurueck.meldung);
      else zeigeRueckmeldung("Wieder am alten Ort");
    },
  });
  return null;
}

/** Knopf und Popup zum Umlagern: Ein Tipp auf den Ort genügt; vorher lässt sich die Menge verkleinern. */
export function Umlagern({ exemplar, name, einheit, variante = "sekundaer", nurIcon }: {
  exemplar: UmlagerbaresExemplar;
  name: string;
  einheit: EinheitName;
  variante?: ButtonVariante;
  nurIcon?: boolean;
}) {
  const [offen, setOffen] = useState(false);
  return (
    <>
      <Button
        variante={variante}
        groesse={nurIcon ? "icon" : "klein"}
        aria-label={nurIcon ? `${name} umlagern` : undefined}
        title={nurIcon ? "Umlagern" : undefined}
        onClick={() => setOffen(true)}
        className={nurIcon ? "relative z-10" : undefined}
      >
        <ArrowRightLeft aria-hidden />
        {!nurIcon && "Umlagern"}
      </Button>
      <Dialog offen={offen} onSchliessen={() => setOffen(false)} titel="Wohin?" beschreibung={name} nurAuswahl unten>
        {offen && <Inhalt exemplar={exemplar} einheit={einheit} fertig={() => setOffen(false)} />}
      </Dialog>
    </>
  );
}

function Inhalt({ exemplar, einheit, fertig }: { exemplar: UmlagerbaresExemplar; einheit: EinheitName; fertig: () => void }) {
  const [menge, setMenge] = useState(mengeFuerEingabe(exemplar.menge));
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  const teilen = exemplar.teilbar && vergleiche(exemplar.menge, "1") > 0;

  function waehle(ziel: string, zielName: string) {
    const wieViel = teilen ? leseMenge(menge) : exemplar.menge;
    if (wieViel === null) {
      setFehler("Bitte eine Zahl angeben, z. B. 3 oder 2,5.");
      return;
    }
    starte(async () => {
      const problem = await fuehreUmlagernAus(exemplar, einheit, ziel, zielName, teilen && vergleiche(wieViel, exemplar.menge) !== 0 ? wieViel : undefined);
      setFehler(problem);
      if (!problem) fertig();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {fehler && <Meldung>{fehler}</Meldung>}
      {teilen && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <MengenFeld aria-label="Menge" wert={menge} onWert={setMenge} min="1" max={exemplar.menge} />
          <span className="text-gedaempft">von {zeigeMenge(exemplar.menge, einheit)}</span>
        </div>
      )}
      <OrtWahl aktuell={exemplar.ort} gesperrt={laeuft} onWahl={waehle} />
    </div>
  );
}
