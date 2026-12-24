"use client";

import { Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { mengeBuchen } from "@/app/(app)/items/aktionen";
import { Button } from "@/components/ui/button";
import { zeigeFehler } from "@/components/ui/rueckmeldung";
import { addiere, einheitZu, subtrahiere, vergleiche, zeigeZahl, type EinheitName } from "@/lib/menge";

/**
 * − und + direkt am Exemplar. Jeder Tipp zählt sofort in der Anzeige; gebucht wird die Summe, sobald die vorige Buchung durch
 * ist. So geht auch bei schnellem Tippen nichts verloren.
 */
export function MengeKnoepfe({ exemplarId, menge, einheit }: { exemplarId: string; menge: string; einheit: EinheitName }) {
  const [stand, setStand] = useState({ wert: menge, bucht: false, vom: menge });
  const offen = useRef("0");
  const laeuft = useRef(false);
  const vomServer = useRef(menge);
  useEffect(() => {
    vomServer.current = menge;
  }, [menge]);
  // Solange gebucht wird, gilt die eigene Rechnung; danach ihr Ergebnis, bis vom Server ein neuer Stand kommt.
  const wert = stand.bucht || stand.vom === menge ? stand.wert : menge;

  async function buche(aenderung: string) {
    offen.current = addiere(offen.current, aenderung);
    setStand({ wert: addiere(wert, aenderung), bucht: true, vom: menge });
    if (laeuft.current) return;
    laeuft.current = true;
    let ergebnis: string | null = null;
    try {
      while (offen.current !== "0") {
        const summe = offen.current;
        offen.current = "0";
        const antwort = await mengeBuchen(exemplarId, summe);
        ergebnis = antwort.status === "ok" ? antwort.wert.menge : null;
        if (antwort.status === "fehler") {
          offen.current = "0";
          zeigeFehler(antwort.meldung);
        }
      }
    } catch {
      offen.current = "0";
      ergebnis = null;
      zeigeFehler("Keine Verbindung. Die Menge ist nicht geändert.");
    }
    laeuft.current = false;
    setStand({ wert: ergebnis ?? vomServer.current, bucht: false, vom: vomServer.current });
  }

  const leer = vergleiche(wert, "0") <= 0;
  return (
    <div className="flex items-center gap-1">
      <Button variante="sekundaer" groesse="icon" aria-label="Eins weniger" disabled={leer} onClick={() => buche(vergleiche(wert, "1") < 0 ? subtrahiere("0", wert) : "-1")}>
        <Minus aria-hidden />
      </Button>
      <span role="status" className="min-w-20 px-1 text-center leading-tight">
        <span className="block text-lg font-semibold tabular-nums">{zeigeZahl(wert)}</span>
        <span className="block text-xs text-gedaempft">{einheitZu(wert, einheit)}</span>
      </span>
      <Button variante="sekundaer" groesse="icon" aria-label="Eins mehr" onClick={() => buche("1")}>
        <Plus aria-hidden />
      </Button>
    </div>
  );
}
