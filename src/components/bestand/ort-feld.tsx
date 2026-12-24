"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { cn } from "@/lib/cn";
import { findeOrt, KEIN_ORT } from "@/lib/ort";
import { OrtKachel, OrtPfad } from "./ort-anzeige";
import { OrtWahl } from "./ort-wahl";
import { useOrte } from "./orte-kontext";

/** Formularfeld für einen Ort: zeigt den gewählten und öffnet „Ort wählen“. `knapp`: eine Zeile ohne Beschriftung, für Listen. */
export function OrtFeld({ wert, onWahl, fehler, knapp }: { wert: string; onWahl: (schluessel: string) => void; fehler?: string; knapp?: boolean }) {
  const daten = useOrte();
  const [offen, setOffen] = useState(false);
  const ort = findeOrt(daten, wert) ?? KEIN_ORT;
  return (
    <div className="flex flex-col gap-1.5">
      {!knapp && <span className="text-sm font-medium">Ort</span>}
      <button type="button" aria-haspopup="dialog" aria-label={`Ort: ${ort.pfad.join(" › ")}. Ändern`} onClick={() => setOffen(true)} className={cn(FELD_KLASSEN, "flex items-center text-left", knapp ? "min-h-11 gap-2 py-1 text-sm" : "min-h-13 gap-3 px-2 py-1.5")}>
        {!knapp && <OrtKachel ort={ort} />}
        <OrtPfad ort={ort} className="flex-1" />
        <ChevronDown className="mr-1 size-4 shrink-0 text-gedaempft" aria-hidden />
      </button>
      {fehler && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {fehler}
        </p>
      )}
      <Dialog offen={offen} onSchliessen={() => setOffen(false)} titel="Ort wählen" nurAuswahl unten>
        {offen && (
          <OrtWahl
            onWahl={(schluessel) => {
              onWahl(schluessel);
              setOffen(false);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
