"use client";

import { Camera, ImagePlus, Images, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { BILD_TYPEN, DATEI_TYPEN } from "@/lib/anhang";
import { cn } from "@/lib/cn";

type Nimm = (dateien: File[]) => void;

/** Unsichtbares Dateifeld; `oeffne` zeigt die Auswahl des Geräts. */
function useDateiWahl(onDateien: Nimm, kamera = false) {
  const ref = useRef<HTMLInputElement>(null);
  const feld = (
    <input
      ref={ref}
      type="file"
      hidden
      data-kamera={kamera || undefined}
      multiple={!kamera}
      accept={kamera ? BILD_TYPEN : DATEI_TYPEN}
      capture={kamera ? "environment" : undefined}
      // Sonst gälte die Auswahl im umgebenden Formular als ungespeicherte Eingabe.
      onInput={(e) => e.stopPropagation()}
      onChange={(e) => {
        const dateien = [...(e.target.files ?? [])];
        // Dieselbe Datei soll sich gleich noch einmal wählen lassen.
        e.target.value = "";
        if (dateien.length > 0) onDateien(dateien);
      }}
    />
  );
  return { feld, oeffne: () => ref.current?.click() };
}

/** Zum Berühren „Foto aufnehmen“ und „Mediathek/Dateien“, mit der Maus eine Auswahl samt Hinweis auf Ziehen und Einfügen. */
export function DateiKnoepfe({ onDateien }: { onDateien: Nimm }) {
  const kamera = useDateiWahl(onDateien, true);
  const auswahl = useDateiWahl(onDateien);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {kamera.feld}
      {auswahl.feld}
      <Button variante="sekundaer" groesse="klein" className="pointer-fine:hidden" onClick={kamera.oeffne}>
        <Camera aria-hidden />
        Foto aufnehmen
      </Button>
      <Button variante="sekundaer" groesse="klein" onClick={auswahl.oeffne}>
        <ImagePlus aria-hidden />
        <span className="hidden pointer-fine:inline">Dateien wählen</span>
        <span className="pointer-fine:hidden">Mediathek/Dateien</span>
      </Button>
      <span className="hidden text-sm text-gedaempft pointer-fine:inline">oder hierher ziehen, oder mit Strg+V einfügen</span>
    </div>
  );
}

/** Ein einzelner Knopf zum Hinzufügen: mit der Maus gleich die Auswahl, zum Berühren erst „Foto aufnehmen“ oder „Mediathek/Dateien“. */
export function HinzufuegenKnopf({ onDateien, kachel, className }: { onDateien: Nimm; kachel?: boolean; className?: string }) {
  const [fragt, setFragt] = useState(false);
  const nimm: Nimm = (dateien) => {
    setFragt(false);
    onDateien(dateien);
  };
  const kamera = useDateiWahl(nimm, true);
  const auswahl = useDateiWahl(nimm);
  const druecke = () => (window.matchMedia("(pointer: coarse)").matches ? setFragt(true) : auswahl.oeffne());
  const text = "Fotos oder Dokumente hinzufügen";
  return (
    <>
      {kamera.feld}
      {auswahl.feld}
      {kachel ? (
        <button
          type="button"
          aria-label={text}
          title={text}
          onClick={druecke}
          className={cn("flex aspect-square items-center justify-center rounded-lg border border-dashed border-feldrand text-gedaempft hover:bg-flaeche-2 hover:text-text", className)}
        >
          <Plus className="size-5" aria-hidden />
        </button>
      ) : (
        <Button variante="geist" groesse="icon" aria-label={text} title={text} onClick={druecke} className={className}>
          <Camera aria-hidden />
        </Button>
      )}
      <Dialog offen={fragt} onSchliessen={() => setFragt(false)} titel="Hinzufügen" nurAuswahl unten>
        <div className="flex flex-col gap-2">
          <Button variante="sekundaer" onClick={kamera.oeffne}>
            <Camera aria-hidden />
            Foto aufnehmen
          </Button>
          <Button variante="sekundaer" onClick={auswahl.oeffne}>
            <Images aria-hidden />
            Mediathek/Dateien
          </Button>
        </div>
      </Dialog>
    </>
  );
}
