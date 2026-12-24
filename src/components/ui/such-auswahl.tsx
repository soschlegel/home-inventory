"use client";

// „Auswahl mit Suche“ für Listen, die lang werden können (Artikelgruppen, Geschäfte). Kurze feste Listen bleiben beim
// <select> aus auswahl.tsx.

import { Check, ChevronDown, Plus } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { passt, rang, suchWoerter } from "@/lib/suchtext";
import type { AuswahlOption } from "./auswahl";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { FELD_HOEHE, FELD_KLASSEN } from "./felder";
import { SuchAbschnitt, SuchListe } from "./such-liste";

/** So viele Einträge stehen ohne und mit Suche da; der Rest wird gezählt. */
const OHNE_SUCHE = 12;
const MIT_SUCHE = 20;
const ZULETZT = 4;
const ABSTAND = 4;

export interface SuchAuswahlProps {
  /** Was gewählt wird, z. B. „Artikelgruppe“; steht im Titel und wird vorgelesen */
  beschriftung: string;
  optionen: AuswahlOption[];
  werte: string[];
  onWerte: (werte: string[]) => void;
  /** Mehrere wählbar; die Auswahl bleibt offen, bis man sie schließt */
  mehrfach?: boolean;
  /** Text, wenn nichts gewählt ist, und Eintrag dafür bei Einfachauswahl, z. B. „Keine“ */
  leer: string;
  /** Kurze Erklärung über der Liste */
  erklaerung?: ReactNode;
  /** Passende Einträge ganz oben, z. B. aus dem Namen abgeleitet; gewählt wird davon nie etwas von selbst */
  passend?: { titel: string; werte: string[] };
  zuletzt?: string[];
  /** Legt einen Eintrag an und liefert ihn, oder den Fehler als Text */
  onAnlegen?: (name: string) => Promise<AuswahlOption | string>;
  onOeffnen?: () => void;
  onSchliessen?: () => void;
  /** Name eines versteckten Felds mit den Werten, durch Komma getrennt */
  name?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  /** Eigenes Aussehen des Knopfs statt eines Formularfelds */
  knopf?: { inhalt: ReactNode; className: string };
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export function SuchAuswahl(props: SuchAuswahlProps) {
  const { beschriftung, optionen, werte, onWerte, mehrfach, leer, name, id, className, disabled, knopf, onOeffnen, onSchliessen } = props;
  /** Am Handy ein Blatt von unten, am Rechner eine Klappliste unter dem Feld */
  const [offen, setOffen] = useState<"blatt" | "liste" | null>(null);
  const [neue, setNeue] = useState<AuswahlOption[]>([]);
  const feld = useRef<HTMLButtonElement>(null);
  const versteckt = useRef<HTMLInputElement>(null);
  const listeId = useId();
  // Eben Angelegtes steht erst nach dem Neuladen der Seite in `optionen`.
  const alle = [...optionen, ...neue.filter((n) => !optionen.some((o) => o.wert === n.wert))];
  const text = werte.flatMap((w) => alle.find((o) => o.wert === w)?.text ?? []).join(", ");

  const istOffen = useRef(false);
  const schliesse = useCallback(() => {
    // Klappliste und Knopf melden das Schließen beide.
    if (!istOffen.current) return;
    istOffen.current = false;
    setOffen(null);
    onSchliessen?.();
  }, [onSchliessen]);

  function waehle(neu: string[]) {
    onWerte(neu);
    // Für den Schutz ungespeicherter Eingaben: Ein verstecktes Feld meldet sich sonst nicht.
    window.setTimeout(() => versteckt.current?.dispatchEvent(new Event("input", { bubbles: true })));
    if (mehrfach) return;
    schliesse();
    feld.current?.focus();
  }

  const inhalt = offen && (
    <Inhalt
      {...props}
      optionen={alle}
      onWerte={waehle}
      onNeu={(o) => setNeue((alt) => [...alt, o])}
      fertig={() => {
        schliesse();
        feld.current?.focus();
      }}
    />
  );
  return (
    <div className={cn("min-w-0", className)}>
      {/* aria-invalid wie bei den anderen Feldern: Rahmen und Sprung zum ersten Fehler hängen daran. */}
      {/* eslint-disable-next-line jsx-a11y/role-supports-aria-props */}
      <button
        ref={feld}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={offen !== null}
        aria-controls={offen === "liste" ? listeId : undefined}
        aria-label={`${beschriftung}: ${text || leer}. Ändern`}
        aria-describedby={props["aria-describedby"]}
        aria-invalid={props["aria-invalid"]}
        // Die Klappliste schließt schon beim Drücken; ohne das öffnete derselbe Klick sie gleich wieder.
        onPointerDown={(e) => {
          if (offen === "liste") e.currentTarget.dataset.warOffen = "ja";
        }}
        onClick={(e) => {
          const warOffen = e.currentTarget.dataset.warOffen;
          delete e.currentTarget.dataset.warOffen;
          if (warOffen) return;
          onOeffnen?.();
          istOffen.current = true;
          setOffen(window.matchMedia("(min-width: 64rem)").matches ? "liste" : "blatt");
        }}
        className={knopf?.className ?? cn(FELD_KLASSEN, FELD_HOEHE, "relative pr-9 text-left")}
      >
        {knopf?.inhalt ?? (
          <>
            <span className={cn("block truncate", !text && "text-gedaempft")}>{text || leer}</span>
            <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-gedaempft" />
          </>
        )}
      </button>
      {name && <input ref={versteckt} type="hidden" name={name} value={werte.join(",")} />}
      {offen === "liste" && (
        <Klappliste id={listeId} feld={feld} beschriftung={beschriftung} onSchliessen={schliesse}>
          {inhalt}
        </Klappliste>
      )}
      <Dialog offen={offen === "blatt"} onSchliessen={schliesse} titel={`${beschriftung} wählen`} nurAuswahl unten>
        {offen === "blatt" && inhalt}
      </Dialog>
    </div>
  );
}

function Inhalt({ beschriftung, optionen, werte, onWerte, mehrfach, leer, erklaerung, passend, zuletzt = [], onAnlegen, onNeu, fertig }: SuchAuswahlProps & { onNeu: (o: AuswahlOption) => void; fertig: () => void }) {
  const [suche, setSuche] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  // Beim Öffnen Gewähltes steht oben und bleibt dort, auch wenn man es abwählt.
  const [anfangs] = useState(werte);
  const eingabe = suche.trim().replace(/\s+/g, " ");
  const woerter = suchWoerter(suche);

  const finde = (liste: string[]) => [...new Set(liste)].flatMap((w) => optionen.find((o) => o.wert === w) ?? []);
  const treffer = optionen.filter((o) => passt(o.text, woerter));
  if (woerter.length > 0) treffer.sort((a, b) => rang(b.text, woerter) - rang(a.text, woerter));
  const gezeigt = treffer.slice(0, woerter.length > 0 ? MIT_SUCHE : OHNE_SUCHE);
  const gibtEs = optionen.some((o) => o.text.toLowerCase() === eingabe.toLowerCase());

  function waehle(wert: string) {
    if (!mehrfach) onWerte(wert ? [wert] : []);
    else onWerte(werte.includes(wert) ? werte.filter((w) => w !== wert) : [...werte, wert]);
  }

  function lege() {
    if (!onAnlegen || laeuft) return;
    starte(async () => {
      const ergebnis = await onAnlegen(eingabe).catch(() => "Das hat nicht geklappt. Bitte erneut versuchen.");
      if (typeof ergebnis === "string") {
        setFehler(ergebnis);
        return;
      }
      onNeu(ergebnis);
      setFehler(null);
      setSuche("");
      waehle(ergebnis.wert);
    });
  }

  const zeile = (o: AuswahlOption) => {
    const an = o.wert ? werte.includes(o.wert) : werte.length === 0;
    return (
      <button
        key={o.wert}
        type="button"
        data-eintrag
        aria-pressed={an}
        onClick={() => waehle(o.wert)}
        className={cn("flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-flaeche-2", !o.wert && "text-gedaempft")}
      >
        <span className="min-w-0 flex-1 break-words">{o.text}</span>
        {an && <Check className="size-4 shrink-0 text-akzent" aria-hidden />}
      </button>
    );
  };
  const oben = finde(passend?.werte ?? []);
  const letzte = optionen.length > OHNE_SUCHE ? finde([...anfangs, ...zuletzt]).slice(0, Math.max(ZULETZT, anfangs.length)) : [];

  return (
    <SuchListe
      beschriftung={`${beschriftung} suchen${onAnlegen ? " oder anlegen" : ""}`}
      suche={suche}
      onSuche={(t) => {
        setSuche(t);
        setFehler(null);
      }}
      fuss={
        (mehrfach || (onAnlegen && eingabe && !gibtEs)) && (
          <div className="flex items-center justify-between gap-2">
            {onAnlegen && eingabe && !gibtEs ? (
              <Button variante="geist" className="-ml-3 min-w-0 shrink" data-eintrag disabled={laeuft} onClick={lege}>
                <Plus aria-hidden />
                <span className="truncate">„{eingabe}“ neu anlegen</span>
              </Button>
            ) : (
              <span />
            )}
            {mehrfach && <Button onClick={fertig}>Fertig</Button>}
          </div>
        )
      }
    >
      {fehler && (
        <p role="alert" className="font-medium text-fehler">
          {fehler}
        </p>
      )}
      {!eingabe && erklaerung && <p className="text-gedaempft">{erklaerung}</p>}
      {eingabe ? (
        <SuchAbschnitt titel={treffer.length > 0 ? "Treffer" : "Nichts gefunden"}>{gezeigt.map(zeile)}</SuchAbschnitt>
      ) : (
        <>
          {!mehrfach && zeile({ wert: "", text: leer })}
          {passend && oben.length > 0 && <SuchAbschnitt titel={passend.titel}>{oben.map(zeile)}</SuchAbschnitt>}
          {letzte.length > 0 && <SuchAbschnitt titel={anfangs.length > 0 ? "Gewählt und zuletzt benutzt" : "Zuletzt benutzt"}>{letzte.map(zeile)}</SuchAbschnitt>}
          {optionen.length > 0 && <SuchAbschnitt titel="Alle">{gezeigt.map(zeile)}</SuchAbschnitt>}
          {optionen.length === 0 && <p className="text-gedaempft">{onAnlegen ? "Noch nichts da. Ein eingetippter Name lässt sich gleich anlegen." : "Noch nichts da."}</p>}
        </>
      )}
      {treffer.length > gezeigt.length && (
        <p className="px-2 text-gedaempft">
          {treffer.length - gezeigt.length} weitere. Tippen grenzt ein.
        </p>
      )}
    </SuchListe>
  );
}

/** Klappliste über allem anderen, auch in Popups. Escape und ein Klick daneben schließen sie; das liefert der Browser. */
function Klappliste({ id, feld, beschriftung, onSchliessen, children }: { id: string; feld: React.RefObject<HTMLButtonElement | null>; beschriftung: string; onSchliessen: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const liste = ref.current;
    if (!liste) return;
    const setze = () => {
      const f = feld.current?.getBoundingClientRect();
      if (!f) return;
      const breite = Math.max(f.width, 340);
      const unten = window.innerHeight - f.bottom - 2 * ABSTAND;
      const hinauf = unten < 320 && f.top > unten;
      Object.assign(liste.style, {
        width: `${breite}px`,
        left: `${Math.max(ABSTAND, Math.min(f.left, document.documentElement.clientWidth - breite - ABSTAND))}px`,
        top: hinauf ? "auto" : `${f.bottom + ABSTAND}px`,
        bottom: hinauf ? `${window.innerHeight - f.top + ABSTAND}px` : "auto",
        maxHeight: `${Math.min(hinauf ? f.top - 2 * ABSTAND : unten, 480)}px`,
      });
    };
    setze();
    liste.showPopover();
    liste.querySelector("input")?.focus();
    const gerollt = (e: Event) => {
      if (!liste.contains(e.target as Node)) setze();
    };
    window.addEventListener("scroll", gerollt, true);
    window.addEventListener("resize", setze);
    return () => {
      window.removeEventListener("scroll", gerollt, true);
      window.removeEventListener("resize", setze);
    };
  }, [feld]);
  return (
    <div
      ref={ref}
      id={id}
      popover="auto"
      role="dialog"
      aria-label={`${beschriftung} wählen`}
      onToggle={(e) => {
        if (e.newState === "closed") onSchliessen();
      }}
      onKeyDown={(e) => {
        // Gilt nur dieser Liste, nicht dem Popup darunter.
        if (e.key === "Escape") e.stopPropagation();
      }}
      className="fixed m-0 overflow-y-auto rounded-xl border border-rand-stark bg-flaeche px-5 pt-4 pb-5 text-sm text-text shadow-2xl"
    >
      {children}
    </div>
  );
}
