"use client";

// Schutz ungespeicherter Eingaben für Detailfeld und Formularseiten: Wer etwas eingegeben hat und schließt, einen Link
// öffnet, zurückgeht oder den Tab schließt, wird erst gefragt.

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { pruefeVerlauf } from "@/lib/verlauf-waechter";
import { SchutzKontext, type Schutz } from "./schutz-kontext";

export function EingabeSchutz({ children, className }: { children: ReactNode; className?: string }) {
  const huelle = useRef<HTMLDivElement>(null);
  const geaendert = useRef(false);
  /** Eintrag im Browserverlauf, zu dem die Eingaben gehören. */
  const verlauf = useRef<{ zustand: unknown; adresse: string } | null>(null);
  const [weiter, setWeiter] = useState<(() => void) | null>(null);

  const schutz = useMemo<Schutz>(
    () => ({
      geaendert: () => {
        geaendert.current = true;
        verlauf.current = { zustand: window.history.state, adresse: window.location.href };
      },
      gespeichert: () => {
        geaendert.current = false;
      },
      frage: (aktion) => {
        if (geaendert.current) setWeiter(() => aktion);
        else aktion();
      },
    }),
    [],
  );

  useEffect(() => {
    // Capture an window: läuft vor den Behandlungen von React und Next.js.
    const klick = (e: MouseEvent) => {
      if (!geaendert.current || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download") || link.getAttribute("href")?.startsWith("#")) return;
      e.preventDefault();
      e.stopPropagation();
      schutz.frage(() => link.click());
    };
    // Zurück und Vor lassen sich nicht verhindern: den verlassenen Eintrag wieder obenauf legen und dann fragen.
    const zurueck = () => {
      if (!geaendert.current || !verlauf.current) return false;
      window.history.pushState(verlauf.current.zustand, "", verlauf.current.adresse);
      schutz.frage(() => window.history.back());
      return true;
    };
    const verlassen = (e: BeforeUnloadEvent) => {
      if (geaendert.current) e.preventDefault();
    };
    window.addEventListener("click", klick, true);
    const verlaufFrei = pruefeVerlauf(zurueck);
    window.addEventListener("beforeunload", verlassen);
    return () => {
      window.removeEventListener("click", klick, true);
      verlaufFrei();
      window.removeEventListener("beforeunload", verlassen);
    };
  }, [schutz]);

  const markiere = useCallback((e: FormEvent) => {
    // React reicht Ereignisse auch aus Popups herauf, die hier nur eingehängt sind.
    if ((e.target as Element).closest("dialog") !== huelle.current?.closest("dialog")) return;
    schutz.geaendert();
  }, [schutz]);

  function verwerfen() {
    geaendert.current = false;
    setWeiter(null);
    weiter?.();
  }

  return (
    <SchutzKontext value={schutz}>
      <div ref={huelle} onInput={markiere} className={className}>
        {children}
        <Dialog
          offen={weiter !== null}
          onSchliessen={() => setWeiter(null)}
          titel="Eingaben verwerfen?"
          beschreibung="Die Änderungen sind noch nicht gespeichert."
          aktionen={
            <>
              <Button variante="sekundaer" onClick={() => setWeiter(null)}>
                Weiter bearbeiten
              </Button>
              <Button variante="gefahr" onClick={verwerfen}>
                Verwerfen
              </Button>
            </>
          }
        />
      </div>
    </SchutzKontext>
  );
}
