"use client";

// Suche der Startseite: Treffer beim Tippen, mit Pfeiltasten und Eingabetaste bedienbar.

import { ArrowRight, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { mitBildern, Vorschaubild } from "@/components/anhaenge/vorschaubild";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { useAbruf } from "@/lib/abruf";
import { cn } from "@/lib/cn";
import { ortAdresse } from "@/lib/ort";
import { beiSuchFokus } from "@/lib/such-fokus";
import { zeigeMenge } from "@/lib/menge";
import type { GegenstandKurz } from "@/server/dienste/intern/bestand";
import type { SuchErgebnis } from "@/server/dienste/uebersicht";
import { Hinweise } from "./hinweise";
import { OrtKachel, OrtPfad } from "./ort-anzeige";

const ORTE_JE_TREFFER = 3;

/** `children` (die Karten der Startseite) stehen nur da, solange nichts eingegeben ist. */
export function Suche({ darfSchreiben, heute, children }: { darfSchreiben: boolean; heute: string; children: ReactNode }) {
  const router = useRouter();
  // Die Eingabe steht in der Adresse: Zurück von einem Treffer zeigt wieder dieselben Treffer.
  const [eingabe, setEingabe] = useState(useSearchParams().get("q") ?? "");
  const [aktiv, setAktiv] = useState(0);
  const feld = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  const listenId = useId();
  const { ergebnis, zu, laedt, fehler } = useAbruf<SuchErgebnis>("/api/internal/search", eingabe);
  const text = eingabe.trim();

  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) feld.current?.focus({ preventScroll: true });
    return beiSuchFokus(() => {
      window.scrollTo(0, 0);
      feld.current?.focus();
      feld.current?.select();
    });
  }, []);

  function aendere(neu: string) {
    setEingabe(neu);
    setAktiv(0);
    window.history.replaceState(window.history.state, "", neu.trim() ? `/?q=${encodeURIComponent(neu.trim())}` : "/");
  }

  const ziele: { href: string; inhalt: ReactNode; art: "treffer" | "weiter" }[] = [];
  if (ergebnis && text) {
    for (const g of ergebnis.eintraege) ziele.push({ href: `/items/${encodeURIComponent(g.id)}`, inhalt: <Treffer g={g} heute={heute} bilder={mitBildern(ergebnis.eintraege)} />, art: "treffer" });
    for (const o of ergebnis.orte) {
      ziele.push({
        href: ortAdresse(o.schluessel),
        art: "treffer",
        inhalt: (
          <span className="flex min-w-0 items-center gap-3">
            <OrtKachel ort={o} />
            <span className="min-w-0 flex-1">
              <span className="block font-medium break-words">{o.name}</span>
              <span className="block text-sm text-gedaempft">
                {o.artName ?? "Raum"} · {o.gesamt === 1 ? "1 Gegenstand" : `${o.gesamt} Gegenstände`}
              </span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-gedaempft" aria-hidden />
          </span>
        ),
      });
    }
    if (ergebnis.gesamt > ergebnis.eintraege.length) {
      ziele.push({ href: `/items?search=${encodeURIComponent(zu)}`, art: "weiter", inhalt: <Weiter icon={ArrowRight}>Alle {ergebnis.gesamt} Gegenstände zeigen</Weiter> });
    }
    if (ergebnis.orteGesamt > ergebnis.orte.length) {
      ziele.push({ href: "/locations", art: "weiter", inhalt: <Weiter icon={ArrowRight}>{ergebnis.orteGesamt - ergebnis.orte.length} weitere passende Orte: zum Ortsbaum</Weiter> });
    }
    if (darfSchreiben) {
      ziele.push({ href: `/new?name=${encodeURIComponent(text)}`, art: "weiter", inhalt: <Weiter icon={Plus}>„{text}“ neu erfassen</Weiter> });
    }
  }
  const treffer = ergebnis ? ergebnis.eintraege.length + ergebnis.orte.length : 0;
  const nichts = ergebnis !== null && treffer === 0;

  function taste(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (ziele.length === 0) return;
      e.preventDefault();
      const neu = (aktiv + (e.key === "ArrowDown" ? 1 : -1) + ziele.length) % ziele.length;
      setAktiv(neu);
      liste.current?.querySelector(`[data-nr="${neu}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      // Noch unterwegs: Der gezeigte Treffer gehört zu einer älteren Eingabe.
      if (!laedt && ziele[aktiv]) router.push(ziele[aktiv].href);
    } else if (e.key === "/" && !eingabe) {
      // Die Taste springt ins Suchfeld; steht der Fokus schon hier, soll sie nicht als Zeichen darin landen.
      e.preventDefault();
    } else if (e.key === "Escape" && eingabe) {
      e.preventDefault();
      aendere("");
    }
  }

  return (
    <>
      <div className="max-w-4xl">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-gedaempft" aria-hidden />
          <input
            ref={feld}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            role="combobox"
            aria-label="Suchen"
            aria-expanded={ziele.length > 0}
            aria-controls={listenId}
            aria-activedescendant={ziele.length > 0 ? `${listenId}-${aktiv}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Was wird gesucht?"
            value={eingabe}
            onChange={(e) => aendere(e.target.value)}
            onKeyDown={taste}
            className={cn(FELD_KLASSEN, "h-14 rounded-xl px-12 text-lg shadow-karte lg:text-lg")}
          />
          {eingabe ? (
            <button
              type="button"
              aria-label="Eingabe löschen"
              onClick={() => {
                aendere("");
                feld.current?.focus();
              }}
              className="absolute top-1/2 right-1.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-gedaempft hover:text-text"
            >
              <X className="size-5" aria-hidden />
            </button>
          ) : (
            <kbd aria-hidden className="absolute top-1/2 right-4 hidden -translate-y-1/2 rounded border border-rand-stark px-1.5 font-sans text-xs text-gedaempft lg:pointer-fine:block">/</kbd>
          )}
        </div>
        <p role="status" className="sr-only">
          {text && ergebnis && !laedt ? (nichts ? "Nichts gefunden" : `${ergebnis.gesamt} Gegenstände gefunden`) : ""}
        </p>
        {text && (
          <div className="mt-3">
            {fehler && <p className="px-2 py-3 text-sm font-medium text-fehler">{fehler}</p>}
            {nichts && !fehler && <p className={cn("px-2 pt-2 pb-3 text-gedaempft", laedt && "opacity-60")}>Zu „{zu}“ ist nichts erfasst.</p>}
            {ziele.length > 0 && (
              <div ref={liste} id={listenId} role="listbox" aria-label="Treffer" className={cn("divide-y divide-rand overflow-hidden rounded-xl border border-rand bg-flaeche shadow-karte transition-opacity", laedt && "opacity-60")}>
                {ziele.map((z, nr) => (
                  <Link
                    key={`${z.art}-${z.href}`}
                    href={z.href}
                    id={`${listenId}-${nr}`}
                    data-nr={nr}
                    role="option"
                    aria-selected={nr === aktiv}
                    tabIndex={-1}
                    onMouseMove={() => setAktiv(nr)}
                    className={cn("block px-4 py-3", nr === aktiv && "lg:bg-flaeche-2")}
                  >
                    {z.inhalt}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div hidden={Boolean(text)}>{children}</div>
    </>
  );
}

function Weiter({ icon: Icon, children }: { icon: typeof Plus; children: ReactNode }) {
  return (
    <span className="flex min-h-7 items-center gap-2 text-sm font-medium text-akzent">
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}

function Treffer({ g, heute, bilder }: { g: GegenstandKurz; heute: string; bilder: boolean }) {
  const mehrere = g.orte.length > 1;
  const angaben = (
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 font-medium break-words">{g.name}</span>
        <span className="shrink-0 font-medium tabular-nums">{g.orte.length === 0 ? <span className="font-normal text-gedaempft">nichts da</span> : zeigeMenge(g.bestand, g.einheit)}</span>
      </span>
      {g.orte.slice(0, ORTE_JE_TREFFER).map(({ ort, menge }) => (
        <span key={ort.schluessel} className="flex min-w-0 items-baseline justify-between gap-4 text-sm">
          <OrtPfad ort={ort} />
          {mehrere && <span className="shrink-0 text-gedaempft tabular-nums">{zeigeMenge(menge, g.einheit)}</span>}
        </span>
      ))}
      {g.orte.length > ORTE_JE_TREFFER && <span className="text-sm text-gedaempft">und {g.orte.length - ORTE_JE_TREFFER} {g.orte.length - ORTE_JE_TREFFER === 1 ? "weiterer Ort" : "weitere Orte"}</span>}
      <Hinweise ablauf={g.ablauf} verliehenAn={g.verliehenAn} heute={heute} />
    </span>
  );
  if (!bilder) return angaben;
  return (
    <span className="flex min-w-0 items-start gap-3">
      <Vorschaubild id={g.bild} />
      {angaben}
    </span>
  );
}
