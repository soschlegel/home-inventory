"use client";

import { PackagePlus, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button, buttonKlassen } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Meldung } from "@/components/ui/meldung";
import { useAbruf } from "@/lib/abruf";
import { cn } from "@/lib/cn";
import { leseMenge, mengeFuerEingabe, vergleiche, zeigeMenge } from "@/lib/menge";
import { ortParameter } from "@/lib/ort";
import type { AblegbaresExemplar, sucheAblegbare } from "@/server/dienste/uebersicht";
import { MengenFeld } from "./mengen-feld";
import { OrtPfad } from "./ort-anzeige";
import { fuehreUmlagernAus } from "./umlagern";

/** Etwas an diesen Ort legen: Vorhandenes suchen und antippen, oder Neues hier erfassen. */
export function HierAblegen({ ziel, zielName }: { ziel: string; zielName: string }) {
  const [offen, setOffen] = useState(false);
  return (
    <>
      <Button onClick={() => setOffen(true)}>
        <PackagePlus aria-hidden />
        Hier ablegen
      </Button>
      <Dialog offen={offen} onSchliessen={() => setOffen(false)} titel="Was kommt hierher?" beschreibung={zielName} nurAuswahl unten>
        {offen && <Inhalt ziel={ziel} zielName={zielName} fertig={() => setOffen(false)} />}
      </Dialog>
    </>
  );
}

function Inhalt({ ziel, zielName, fertig }: { ziel: string; zielName: string; fertig: () => void }) {
  const [suche, setSuche] = useState("");
  const [gewaehlt, setGewaehlt] = useState<AblegbaresExemplar | null>(null);
  const [menge, setMenge] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  const { ergebnis, zu, laedt, fehler: abrufFehler } = useAbruf<Awaited<ReturnType<typeof sucheAblegbare>>>("/api/internal/placeable", suche);
  const text = suche.trim();

  function ablegen(e: AblegbaresExemplar, teil?: string) {
    starte(async () => {
      const problem = await fuehreUmlagernAus({ ...e, ort: e.ort.schluessel }, e.einheit, ziel, zielName, teil);
      setFehler(problem);
      if (!problem) fertig();
    });
  }

  if (gewaehlt) {
    const wieViel = leseMenge(menge);
    return (
      <div className="flex flex-col gap-4">
        {fehler && <Meldung>{fehler}</Meldung>}
        <div>
          <p className="font-medium break-words">{gewaehlt.name}</p>
          <OrtPfad ort={gewaehlt.ort} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <MengenFeld aria-label="Menge" wert={menge} onWert={setMenge} min="1" max={gewaehlt.menge} />
          <span className="text-gedaempft">von {zeigeMenge(gewaehlt.menge, gewaehlt.einheit)}</span>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variante="geist" disabled={laeuft} onClick={() => setGewaehlt(null)}>
            Zurück
          </Button>
          <Button disabled={laeuft || wieViel === null} onClick={() => ablegen(gewaehlt, wieViel !== null && vergleiche(wieViel, gewaehlt.menge) !== 0 ? wieViel : undefined)}>
            {laeuft ? "Bitte warten …" : "Hier ablegen"}
          </Button>
        </div>
      </div>
    );
  }

  const eintraege = ergebnis?.eintraege.filter((e) => e.ort.schluessel !== ziel) ?? [];
  return (
    <div className="flex flex-col gap-3">
      {(fehler ?? abrufFehler) && <Meldung>{fehler ?? abrufFehler}</Meldung>}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gedaempft" aria-hidden />
        <Eingabefeld autoFocus type="search" autoComplete="off" aria-label="Gegenstand suchen" placeholder="Vorhandenen Gegenstand suchen" value={suche} onChange={(e) => setSuche(e.target.value)} className="pl-9" />
      </div>
      {text && ergebnis && (
        <div className={cn("flex flex-col", laedt && "opacity-60")}>
          {eintraege.length === 0 && <p className="px-2 py-2 text-gedaempft">{ergebnis.eintraege.length > 0 ? "Liegt schon hier." : `Zu „${zu}“ ist nichts da, was sich hierher legen lässt.`}</p>}
          {eintraege.map((e) => (
            <button
              key={e.id}
              type="button"
              disabled={laeuft}
              onClick={() => {
                if (e.teilbar && vergleiche(e.menge, "1") > 0) {
                  setMenge(mengeFuerEingabe(e.menge));
                  setGewaehlt(e);
                } else ablegen(e);
              }}
              className="flex min-h-13 w-full min-w-0 items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-flaeche-2"
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-medium break-words">{e.name}</span>
                <OrtPfad ort={e.ort} />
              </span>
              <span className="shrink-0 font-medium tabular-nums">{zeigeMenge(e.menge, e.einheit)}</span>
            </button>
          ))}
          {ergebnis.gesamt > ergebnis.gezeigt && <p className="px-2 py-2 text-gedaempft">{ergebnis.gesamt - ergebnis.gezeigt} weitere passen. Genauer suchen hilft.</p>}
        </div>
      )}
      <Link href={`/new?location=${encodeURIComponent(ortParameter(ziel))}${text ? `&name=${encodeURIComponent(text)}` : ""}`} className={cn(buttonKlassen("geist"), "-ml-1 max-w-full self-start")}>
        <Plus aria-hidden />
        <span className="truncate">{text ? `„${text}“ hier neu erfassen` : "Neuen Gegenstand hier erfassen"}</span>
      </Link>
    </div>
  );
}
