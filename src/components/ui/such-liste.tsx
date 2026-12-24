"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Eingabefeld } from "./eingabefeld";

/**
 * Gerüst zum Auswählen aus langen Listen: Suchfeld, Einträge, unten ein fester Fuß („neu anlegen“). Einträge sind Knöpfe mit
 * `data-eintrag`: Pfeiltasten gehen sie durch, die Eingabetaste im Suchfeld nimmt bei einer Suche den ersten.
 */
export function SuchListe({ beschriftung, suche, onSuche, children, fuss }: {
  beschriftung: string;
  suche: string;
  onSuche: (text: string) => void;
  children: ReactNode;
  fuss?: ReactNode;
}) {
  const huelle = useRef<HTMLDivElement>(null);
  const feld = useRef<HTMLInputElement>(null);

  // Am Handy verdeckte die Tastatur sonst, was ohne Suche oben steht.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) feld.current?.focus();
  }, []);

  function taste(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    const eintraege = [...(huelle.current?.querySelectorAll<HTMLButtonElement>("button[data-eintrag]:not(:disabled)") ?? [])];
    if (e.key === "Enter" && e.target === feld.current) {
      // Sonst schickte die Eingabetaste ein umgebendes Formular ab.
      e.preventDefault();
      if (suche.trim()) eintraege[0]?.click();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const stelle = eintraege.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : -1);
    if (stelle < 0) feld.current?.focus();
    else eintraege[Math.min(stelle, eintraege.length - 1)]?.focus();
  }

  return (
    // Tippen im Suchfeld ist keine Eingabe des umgebenden Formulars.
    <div ref={huelle} onKeyDown={taste} onInput={(e) => e.stopPropagation()} className="flex flex-col gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gedaempft" aria-hidden />
        <Eingabefeld ref={feld} type="search" enterKeyHint="go" autoComplete="off" aria-label={beschriftung} placeholder={beschriftung} value={suche} onChange={(e) => onSuche(e.target.value)} className="pl-9" />
      </div>
      <div className="flex flex-col gap-4">{children}</div>
      {fuss && <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-rand bg-flaeche px-5 py-3">{fuss}</div>}
    </div>
  );
}

export function SuchAbschnitt({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 text-xs font-medium text-gedaempft">{titel}</h3>
      {children}
    </section>
  );
}
