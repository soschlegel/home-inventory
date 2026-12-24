"use client";

// Großansicht der Fotos: Pfeiltasten und Wischen blättern, Rad, Doppelklick, Kneifen und die Tasten + − 0 zoomen; Esc, Kreuz und
// „Zurück“ schließen. Zurück klappt, weil das Öffnen einen Eintrag im Browserverlauf anlegt.

import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Star, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { anhaengeSortieren, hauptfotoSetzen } from "@/app/(app)/attachments/aktionen";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { zeigeFehler } from "@/components/ui/rueckmeldung";
import { dateiAdresse, vorschauAdresse, type AnhangAnzeige } from "@/lib/anhang";
import { pruefeVerlauf } from "@/lib/verlauf-waechter";
import { AnhangWerkzeuge } from "./werkzeuge";

const MAX_ZOOM = 6;
const WISCHWEG = 50;
/** Ab dieser Breite in Gerätepunkten reicht das Vorschaubild nicht mehr. */
const VORSCHAU_REICHT = 1500;
const GANZ = { zoom: 1, x: 0, y: 0 };

/** Welches Foto offen ist. `oeffne` gehört in den Klick auf das Vorschaubild. */
export function useGrossansicht() {
  const [offen, setOffen] = useState<string | null>(null);
  const oeffne = (id: string) => {
    // Nur ein Eintrag im Verlauf derselben Seite; den Zustand des Routers behält er.
    window.history.pushState(window.history.state, "", window.location.href);
    setOffen(id);
  };
  const zu = useCallback(() => setOffen(null), []);
  return { offen, oeffne, zu };
}

interface GrossansichtProps {
  /** Start-Foto */
  offen: string;
  onZu: () => void;
  /** in der gezeigten Reihenfolge */
  fotos: AnhangAnzeige[];
  /** alle Anhänge des Orts, fürs Umsortieren */
  alle: AnhangAnzeige[];
  ort: string;
  ortName: string;
  schreiben: boolean;
  verwalten: boolean;
}

export function Grossansicht({ offen, onZu, fotos, alle, ort, ortName, schreiben, verwalten }: GrossansichtProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [stelle, setStelle] = useState(() => ({ id: offen, nr: Math.max(0, fotos.findIndex((f) => f.id === offen)) }));
  const gefunden = fotos.findIndex((f) => f.id === stelle.id);
  // Gelöscht: Das nächste rückt an seine Stelle.
  const nr = gefunden >= 0 ? gefunden : Math.min(stelle.nr, fotos.length - 1);
  const foto = fotos.at(nr);
  const leer = fotos.length === 0;
  const [laeuft, starte] = useTransition();

  const schliesse = useCallback(() => window.history.back(), []);

  useEffect(() => {
    const element = dialog.current;
    const vorher = document.activeElement;
    element?.showModal();
    const frei = pruefeVerlauf(() => {
      onZu();
      return true;
    });
    return () => {
      frei();
      element?.close();
      // Safari gibt angeklickten Knöpfen keinen Fokus; dann bleibt er, wo er war.
      if (vorher instanceof HTMLElement && vorher.isConnected) vorher.focus({ preventScroll: true });
    };
  }, [onZu]);

  useEffect(() => {
    if (leer) schliesse();
  }, [leer, schliesse]);

  // Die Nachbarn schon holen, damit das Blättern nicht wartet.
  useEffect(() => {
    for (const nachbar of [fotos[nr + 1], fotos[nr - 1]]) if (nachbar) new Image().src = vorschauAdresse(nachbar.id, 1280);
  }, [fotos, nr]);

  function gehe(um: number) {
    const ziel = fotos.length > 1 ? fotos[(nr + um + fotos.length) % fotos.length] : undefined;
    if (ziel) setStelle({ id: ziel.id, nr: fotos.indexOf(ziel) });
  }

  function fuehre(aktion: () => Promise<AktionsErgebnis>) {
    starte(async () => {
      const ergebnis = await aktion();
      if (ergebnis.status === "fehler") zeigeFehler(ergebnis.meldung);
    });
  }

  /** Tauscht mit dem Nachbarn; das Hauptfoto steht immer vorn und tauscht nicht. */
  const tauschbar = (um: number) => Boolean(foto && !foto.hauptfoto && fotos[nr + um] && !fotos[nr + um].hauptfoto);
  function tausche(um: number) {
    if (!foto) return;
    const ids = alle.map((a) => a.id);
    const [a, b] = [ids.indexOf(foto.id), ids.indexOf(fotos[nr + um].id)];
    [ids[a], ids[b]] = [ids[b], ids[a]];
    fuehre(() => anhaengeSortieren(ort, ids));
  }

  function taste(e: KeyboardEvent) {
    // Popups (Bearbeiten, Löschen) liegen im selben Baum, haben aber ihre eigenen Tasten.
    if ((e.target as Element).closest("dialog") !== dialog.current) return;
    if (e.key === "Escape") schliesse();
    else if (e.key === "ArrowLeft") gehe(-1);
    else if (e.key === "ArrowRight") gehe(1);
    else return;
    e.preventDefault();
  }

  return (
    <dialog
      ref={dialog}
      aria-label={`Fotos von ${ortName}`}
      onKeyDown={taste}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        schliesse();
      }}
      // Dunkel in beiden Farbschemata: Neben hellen Flächen wirken Fotos flau.
      className="dark m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-grund p-0 text-text"
    >
      {foto && (
        <div className="flex h-full flex-col">
          <header className="flex items-center gap-2 px-2 py-1.5 lg:px-4">
            <div className="min-w-0 flex-1 px-2">
              <p className="truncate text-sm font-medium">{foto.titel ?? ortName}</p>
              <p aria-live="polite" className="text-xs text-gedaempft tabular-nums">
                {foto.hauptfoto && fotos.length > 1 && "Hauptfoto · "}
                {nr + 1} von {fotos.length}
              </p>
            </div>
            <Button variante="geist" groesse="icon" aria-label="Schließen" title="Schließen (Esc)" onClick={schliesse}>
              <X className="size-5!" aria-hidden />
            </Button>
          </header>
          <Buehne key={foto.id} foto={foto} alt={foto.titel ?? `Foto ${nr + 1} von ${ortName}`} onWisch={gehe}>
            {fotos.length > 1 && (
              <>
                <Blaettern seite="links" onClick={() => gehe(-1)} />
                <Blaettern seite="rechts" onClick={() => gehe(1)} />
              </>
            )}
          </Buehne>
          {schreiben && (
            <footer className="flex flex-wrap items-center justify-center gap-1 px-2 pt-1.5 pb-[calc(var(--rand-unten)+0.375rem)]">
              {fotos.length > 1 && foto.art === "FOTO" && (
                <>
                  <Button variante="geist" groesse="klein" disabled={laeuft || foto.hauptfoto} onClick={() => fuehre(() => hauptfotoSetzen(foto.id))}>
                    <Star aria-hidden className={foto.hauptfoto ? "fill-current" : undefined} />
                    {foto.hauptfoto ? "Hauptfoto" : "Als Hauptfoto"}
                  </Button>
                  <Button variante="geist" groesse="icon" aria-label="Weiter nach vorn" title="Weiter nach vorn" disabled={laeuft || !tauschbar(-1)} onClick={() => tausche(-1)}>
                    <ArrowLeft aria-hidden />
                  </Button>
                  <Button variante="geist" groesse="icon" aria-label="Weiter nach hinten" title="Weiter nach hinten" disabled={laeuft || !tauschbar(1)} onClick={() => tausche(1)}>
                    <ArrowRight aria-hidden />
                  </Button>
                </>
              )}
              <AnhangWerkzeuge key={foto.id} a={foto} verwalten={verwalten} />
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}

function Blaettern({ seite, onClick }: { seite: "links" | "rechts"; onClick: () => void }) {
  const Icon = seite === "links" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={seite === "links" ? "Voriges Foto" : "Nächstes Foto"}
      onClick={onClick}
      className={`absolute top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-flaeche/80 text-text hover:bg-flaeche-2 pointer-coarse:hidden ${seite === "links" ? "left-4" : "right-4"}`}
    >
      <Icon className="size-6" aria-hidden />
    </button>
  );
}

/** Ein Foto mit Zoom und Verschieben. Je Foto neu eingehängt, darum beginnt jedes wieder ganz. */
function Buehne({ foto, alt, onWisch, children }: { foto: AnhangAnzeige; alt: string; onWisch: (um: number) => void; children: ReactNode }) {
  const flaeche = useRef<HTMLDivElement>(null);
  const [lage, setLage] = useState(GANZ);
  const [zieht, setZieht] = useState(false);
  const [original, setOriginal] = useState(false);
  /** Finger bzw. Maus auf dem Foto */
  const zeiger = useRef(new Map<number, { x: number; y: number }>());
  const wisch = useRef(0);

  /** Zoomt um den Punkt (Fensterkoordinaten), ohne Punkt um die Mitte. */
  const zoome = useCallback((faktor: number, um?: { x: number; y: number }) => {
    const r = flaeche.current?.getBoundingClientRect();
    if (!r) return;
    const px = um ? um.x - r.left - r.width / 2 : 0;
    const py = um ? um.y - r.top - r.height / 2 : 0;
    setLage((alt) => {
      const zoom = Math.min(MAX_ZOOM, Math.max(1, alt.zoom * faktor));
      if (zoom === 1) return GANZ;
      const k = zoom / alt.zoom;
      return begrenze({ zoom, x: px - (px - alt.x) * k, y: py - (py - alt.y) * k }, r);
    });
    if (faktor > 1) setOriginal(true);
  }, []);

  useEffect(() => {
    const element = flaeche.current;
    if (!element) return;
    const breite = Math.max(element.clientWidth, element.clientHeight) * window.devicePixelRatio;
    if (breite > VORSCHAU_REICHT) setOriginal(true);
    // Nicht über React: Dessen Listener kann das Zoomen der ganzen Seite (Strg und Rad) nicht verhindern.
    const rad = (e: WheelEvent) => {
      e.preventDefault();
      zoome(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.002)), { x: e.clientX, y: e.clientY });
    };
    const taste = (e: globalThis.KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || (e.target as Element).closest("dialog") !== element.closest("dialog")) return;
      if (e.key === "+") zoome(1.5);
      else if (e.key === "-") zoome(1 / 1.5);
      else if (e.key === "0") setLage(GANZ);
    };
    element.addEventListener("wheel", rad, { passive: false });
    window.addEventListener("keydown", taste);
    return () => {
      element.removeEventListener("wheel", rad);
      window.removeEventListener("keydown", taste);
    };
  }, [zoome]);

  function runter(e: PointerEvent) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    zeiger.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    wisch.current = 0;
    setZieht(true);
  }

  function bewegt(e: PointerEvent) {
    const alt = zeiger.current.get(e.pointerId);
    if (!alt) return;
    const neu = { x: e.clientX, y: e.clientY };
    const andere = [...zeiger.current].find(([id]) => id !== e.pointerId)?.[1];
    zeiger.current.set(e.pointerId, neu);
    if (andere) {
      wisch.current = 0;
      const abstand = (p: { x: number; y: number }) => Math.hypot(p.x - andere.x, p.y - andere.y);
      zoome(abstand(neu) / Math.max(1, abstand(alt)), { x: (neu.x + andere.x) / 2, y: (neu.y + andere.y) / 2 });
      return;
    }
    const [dx, dy] = [neu.x - alt.x, neu.y - alt.y];
    const r = flaeche.current?.getBoundingClientRect();
    if (lage.zoom > 1 && r) setLage((l) => begrenze({ ...l, x: l.x + dx, y: l.y + dy }, r));
    else {
      wisch.current += dx;
      setLage({ ...GANZ, x: wisch.current });
    }
  }

  function hoch(e: PointerEvent) {
    if (!zeiger.current.delete(e.pointerId) || zeiger.current.size > 0) return;
    setZieht(false);
    if (lage.zoom > 1) return;
    setLage(GANZ);
    if (e.type === "pointerup" && Math.abs(wisch.current) > WISCHWEG) onWisch(wisch.current < 0 ? 1 : -1);
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={flaeche}
        data-buehne
        onPointerDown={runter}
        onPointerMove={bewegt}
        onPointerUp={hoch}
        onPointerCancel={hoch}
        onDoubleClick={(e) => (lage.zoom > 1 ? setLage(GANZ) : zoome(2.5, { x: e.clientX, y: e.clientY }))}
        className={`absolute inset-0 touch-none overflow-hidden select-none ${lage.zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- siehe Foto in vorschaubild.tsx */}
        <img
          src={original ? dateiAdresse(foto.id) : vorschauAdresse(foto.id, 1280)}
          alt={alt}
          draggable={false}
          style={{ transform: `translate(${lage.x}px, ${lage.y}px) scale(${lage.zoom})`, backgroundImage: `url("${vorschauAdresse(foto.id, 1280)}")` }}
          className={`size-full bg-contain bg-center bg-no-repeat object-contain ${zieht ? "" : "motion-safe:transition-transform motion-safe:duration-150"}`}
        />
      </div>
      {children}
      <div className="absolute right-4 bottom-3 hidden items-center gap-1 rounded-lg bg-flaeche/80 pointer-fine:flex">
        <Button variante="geist" groesse="icon" aria-label="Verkleinern" title="Verkleinern (−)" disabled={lage.zoom === 1} onClick={() => zoome(1 / 1.5)}>
          <ZoomOut aria-hidden />
        </Button>
        <Button variante="geist" groesse="icon" aria-label="Vergrößern" title="Vergrößern (+)" disabled={lage.zoom === MAX_ZOOM} onClick={() => zoome(1.5)}>
          <ZoomIn aria-hidden />
        </Button>
      </div>
    </div>
  );
}

/** Das vergrößerte Foto lässt sich nicht ganz aus dem Bild schieben. */
function begrenze(l: typeof GANZ, r: DOMRect): typeof GANZ {
  const [mx, my] = [(r.width * (l.zoom - 1)) / 2, (r.height * (l.zoom - 1)) / 2];
  return { zoom: l.zoom, x: Math.min(mx, Math.max(-mx, l.x)), y: Math.min(my, Math.max(-my, l.y)) };
}
