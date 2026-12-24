"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SchutzKontext } from "@/components/formular/schutz-kontext";
import { cn } from "@/lib/cn";
import { Button } from "./button";

export interface DialogProps {
  offen: boolean;
  onSchliessen: () => void;
  titel: ReactNode;
  beschreibung?: ReactNode;
  children?: ReactNode;
  /** Knöpfe im Fuß, z. B. Abbrechen und Speichern. */
  aktionen?: ReactNode;
  /** Zum Auswählen statt Ausfüllen: Eingaben (etwa in einem Suchfeld) hindern nicht am Schließen. */
  nurAuswahl?: boolean;
  /** Am Handy vom unteren Rand aus, in Reichweite des Daumens */
  unten?: boolean;
}

/**
 * Popup auf Basis von <dialog>: Fokusfalle, Escape, Hintergrund-Sperre und Rückgabe des Fokus liefert der Browser. Für
 * Bestätigungen und bis etwa fünf Felder; Größeres gehört ins Detailfeld oder auf eine eigene Seite.
 *
 * Klick auf den Hintergrund und Escape schließen nur, solange nichts eingegeben wurde; sonst bleibt das Popup offen und
 * weist darauf hin. „Abbrechen“ und das Kreuz schließen immer.
 */
export function Dialog({ offen, onSchliessen, titel, beschreibung, children, aktionen, nurAuswahl, unten }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titelId = useId();
  const beschreibungId = useId();
  const geaendert = useRef(false);
  const [warnung, setWarnung] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (offen && !dialog.open) {
      geaendert.current = false;
      setWarnung(false);
      dialog.showModal();
    }
    if (!offen && dialog.open) dialog.close();
  }, [offen]);

  /** Schließen ohne ausdrücklichen Knopf: bei Eingaben nur warnen. */
  function nebenbeiSchliessen(): boolean {
    if (!geaendert.current) return true;
    setWarnung(true);
    return false;
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titelId}
      aria-describedby={beschreibung ? beschreibungId : undefined}
      // React reicht auch die Ereignisse eines Popups in diesem Popup herauf; sie gelten nur dem inneren.
      onClose={(e) => {
        if (e.target === e.currentTarget) onSchliessen();
      }}
      // Escape schon beim Tastendruck abfangen: Das `cancel`-Ereignis lässt Chrome ohne vorherige Nutzeraktion im Dialog
      // nicht abbrechen; `cancel` bleibt für andere Wege (z. B. die Zurück-Geste).
      onKeyDown={(e) => {
        if (e.key === "Escape" && (e.target as Element).closest("dialog") === e.currentTarget && !nebenbeiSchliessen()) e.preventDefault();
      }}
      onCancel={(e) => {
        if (e.target === e.currentTarget && !nebenbeiSchliessen()) e.preventDefault();
      }}
      onInput={(e) => {
        if ((e.target as Element).closest("dialog") !== e.currentTarget) return;
        geaendert.current = !nurAuswahl;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && nebenbeiSchliessen()) onSchliessen();
      }}
      className={cn(
        "max-h-[calc(100dvh-2rem)] overflow-y-auto border border-rand bg-flaeche p-0 text-text shadow-2xl",
        unten
          ? "mx-auto mt-auto mb-0 w-full max-w-lg rounded-t-2xl pb-(--rand-unten) sm:m-auto sm:w-[calc(100%-2rem)] sm:rounded-xl"
          : "m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl",
        "backdrop:bg-black/45",
      )}
    >
      <div className={cn("flex items-start justify-between gap-3 pt-4 pr-3 pl-5", !children && "pb-5")}>
        <div className="pt-1.5">
          <h2 id={titelId} className="text-base font-semibold tracking-tight">
            {titel}
          </h2>
          {beschreibung && (
            <p id={beschreibungId} className="mt-1 text-sm text-gedaempft">
              {beschreibung}
            </p>
          )}
        </div>
        <Button variante="geist" groesse="icon" onClick={onSchliessen} aria-label="Schließen">
          <X aria-hidden />
        </Button>
      </div>
      {warnung && (
        <p role="status" className="mx-5 mt-3 rounded-lg bg-warnung-weich px-3.5 py-2.5 text-sm font-medium text-warnung">
          Die Eingaben sind noch nicht gespeichert. Zum Verwerfen „Abbrechen“ wählen.
        </p>
      )}
      {children && (
        <SchutzKontext value={null}>
          <div className="px-5 pt-4 pb-5 text-sm">{children}</div>
        </SchutzKontext>
      )}
      {aktionen && <div className="flex flex-wrap justify-end gap-2 border-t border-rand px-5 py-3">{aktionen}</div>}
    </dialog>
  );
}
