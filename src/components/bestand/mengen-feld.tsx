"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { addiere, leseMenge, mengeFuerEingabe, subtrahiere, vergleiche } from "@/lib/menge";

/** Zahlenfeld für eine Menge mit − und + daneben. `wert` ist der eingetippte Text, auch wenn er noch keine Zahl ist. */
export function MengenFeld({ wert, onWert, min = "0", max, id, name, ...rest }: {
  wert: string;
  onWert: (wert: string) => void;
  min?: string;
  max?: string;
  id?: string;
  name?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  required?: boolean;
}) {
  const menge = leseMenge(wert);
  const setze = (neu: string) => onWert(mengeFuerEingabe(vergleiche(neu, min) < 0 ? min : max && vergleiche(neu, max) > 0 ? max : neu));
  return (
    <div className="flex items-center gap-1.5">
      <Button variante="sekundaer" groesse="icon" aria-label="Eins weniger" disabled={menge !== null && vergleiche(menge, min) <= 0} onClick={() => setze(subtrahiere(menge ?? "1", "1"))}>
        <Minus aria-hidden />
      </Button>
      <div className="w-20 shrink-0">
        <Eingabefeld id={id} name={name} inputMode="decimal" autoComplete="off" value={wert} onChange={(e) => onWert(e.target.value)} onFocus={(e) => e.target.select()} className="px-1 text-center tabular-nums" {...rest} />
      </div>
      <Button variante="sekundaer" groesse="icon" aria-label="Eins mehr" disabled={menge !== null && max !== undefined && vergleiche(menge, max) >= 0} onClick={() => setze(addiere(menge ?? "0", "1"))}>
        <Plus aria-hidden />
      </Button>
    </div>
  );
}
