"use client";

// Fotos für etwas, das es noch nicht gibt (Schnellerfassung): Sie warten hier, bis der Gegenstand gespeichert ist.

import { FileText, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { zeigeFehler } from "@/components/ui/rueckmeldung";
import { MAX_JE_VORGANG } from "@/lib/anhang";
import { cn } from "@/lib/cn";
import { useAblage } from "./ablage";
import { DateiKnoepfe } from "./hinzufuegen";

export function FotoWahl({ dateien, onDateien }: { dateien: File[]; onDateien: (dateien: File[]) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const nimm = (neue: File[]) => {
    const alle = [...dateien, ...neue];
    if (alle.length > MAX_JE_VORGANG) zeigeFehler(`Höchstens ${MAX_JE_VORGANG} Dateien auf einmal; weitere gehen danach auf der Seite des Gegenstands.`);
    onDateien(alle.slice(0, MAX_JE_VORGANG));
  };
  const ziel = useAblage(ref, nimm);
  return (
    <div ref={ref} role="group" aria-label="Fotos" className={cn("flex flex-col gap-3 rounded-lg", ziel && "outline-2 outline-offset-4 outline-akzent")}>
      {dateien.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {dateien.map((datei, i) => (
            <Gewaehlt key={`${i}-${datei.name}-${datei.lastModified}`} datei={datei} onWeg={() => onDateien(dateien.filter((d) => d !== datei))} />
          ))}
        </ul>
      )}
      <DateiKnoepfe onDateien={nimm} />
    </div>
  );
}

function Gewaehlt({ datei, onWeg }: { datei: File; onWeg: () => void }) {
  const bild = useRef<HTMLImageElement>(null);
  const [zeigbar, setZeigbar] = useState(datei.type.startsWith("image/"));
  useEffect(() => {
    if (!bild.current) return;
    const adresse = URL.createObjectURL(datei);
    bild.current.src = adresse;
    return () => URL.revokeObjectURL(adresse);
  }, [datei]);
  return (
    <li className="relative size-20 overflow-hidden rounded-lg border border-rand bg-flaeche-2">
      {zeigbar ? (
        // eslint-disable-next-line @next/next/no-img-element -- liegt nur im Browser
        <img ref={bild} alt={datei.name} onError={() => setZeigbar(false)} className="size-full object-cover" />
      ) : (
        <span className="flex size-full flex-col items-center justify-center gap-1 px-1 text-xs text-gedaempft">
          <FileText className="size-5" aria-hidden />
          <span className="w-full truncate text-center">{datei.name}</span>
        </span>
      )}
      <button type="button" aria-label={`${datei.name} entfernen`} onClick={onWeg} className="absolute top-0 right-0 flex size-11 items-start justify-end p-1">
        <span className="flex size-6 items-center justify-center rounded-full border border-rand bg-flaeche text-text shadow-karte">
          <X className="size-3.5" aria-hidden />
        </span>
      </button>
    </li>
  );
}
