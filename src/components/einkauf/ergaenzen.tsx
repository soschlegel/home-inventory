"use client";

import { Package, Plus, Shapes, type LucideIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { useAbruf } from "@/lib/abruf";
import { cn } from "@/lib/cn";
import { zeigeMenge } from "@/lib/menge";
import type { ListenTreffer } from "@/server/dienste/einkaufsliste";

/** Suchfeld zum Ergänzen: Vorhandenes antippen oder den getippten Text übernehmen (Eingabetaste). */
export function Ergaenzen({ beschriftung, nurGegenstaende, onTreffer, onText, textKnopf }: {
  beschriftung: string;
  nurGegenstaende?: boolean;
  onTreffer: (treffer: ListenTreffer) => void;
  onText: (text: string) => void;
  /** Beschriftung des Eintrags für den getippten Text */
  textKnopf: (text: string) => ReactNode;
}) {
  const [text, setText] = useState("");
  const feld = useRef<HTMLInputElement>(null);
  const { ergebnis, laedt } = useAbruf<{ gruppen: ListenTreffer[]; gegenstaende: ListenTreffer[] }>("/api/internal/shopping-search", text);
  const eingabe = text.trim();
  const treffer = ergebnis ? [...(nurGegenstaende ? [] : ergebnis.gruppen), ...ergebnis.gegenstaende] : [];

  function fertig(aktion: () => void) {
    aktion();
    setText("");
    feld.current?.focus();
  }
  const zeile = (schluessel: string, Icon: LucideIcon, inhalt: ReactNode, aktion: () => void, zusatz?: ReactNode) => (
    <li key={schluessel}>
      <button type="button" onClick={() => fertig(aktion)} className="flex min-h-12 w-full min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-flaeche-2">
        <Icon className="size-4 shrink-0 text-gedaempft" aria-hidden />
        <span className="min-w-0 flex-1 break-words">{inhalt}</span>
        {zusatz && <span className="shrink-0 text-sm text-gedaempft tabular-nums">{zusatz}</span>}
      </button>
    </li>
  );

  return (
    <div className="flex flex-col gap-1">
      <div className="relative">
        <Plus className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gedaempft" aria-hidden />
        <Eingabefeld
          ref={feld}
          type="search"
          autoComplete="off"
          enterKeyHint="done"
          aria-label={beschriftung}
          placeholder={beschriftung}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (eingabe) fertig(() => onText(eingabe));
          }}
          className="pl-9"
        />
      </div>
      {eingabe && (
        <ul className={cn("rounded-xl border border-rand bg-flaeche p-1 shadow-karte", laedt && "[&_li:not(:last-child)]:opacity-60")}>
          {treffer.map((t) =>
            zeile(t.schluessel, t.schluessel.startsWith("gruppe:") ? Shapes : Package, <span className="font-medium">{t.name}</span>, () => onTreffer(t), t.bestand ? `${zeigeMenge(t.bestand, t.einheit)} da` : "Gruppe"),
          )}
          {zeile("text", Plus, textKnopf(eingabe), () => onText(eingabe))}
        </ul>
      )}
    </div>
  );
}
