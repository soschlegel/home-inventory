"use client";

import { ChevronRight, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { cn } from "@/lib/cn";
import { ortAdresse, unterbaum, type OrtEintrag } from "@/lib/ort";
import { OrtKachel } from "./ort-anzeige";
import { useOrte } from "./orte-kontext";

const SPEICHER = "orte-aufgeklappt";
const EREIGNIS = "orte-aufgeklappt-geaendert";

function abonnieren(rueckruf: () => void) {
  window.addEventListener(EREIGNIS, rueckruf);
  return () => window.removeEventListener(EREIGNIS, rueckruf);
}
/** Vor dem ersten Klappen: Auf breiten Schirmen ist Platz für alles, am Handy stehen nur die Orte direkt im Raum. */
const ALLE = "alle";
const lies = () => {
  let gespeichert: string | null = null;
  try {
    gespeichert = window.sessionStorage.getItem(SPEICHER);
  } catch {
    // ohne Speicherzugriff gilt der Anfangszustand
  }
  return gespeichert ?? (window.matchMedia("(width >= 64rem)").matches ? ALLE : null);
};

/** Ein Eintrag je Raum mit seinen Orten; was aufgeklappt ist, bleibt es, bis der Browser-Tab zugeht. */
export function OrteBaum() {
  const { orte, standorte } = useOrte();
  const text = useSyncExternalStore(abonnieren, lies, () => null);
  const mitUnterorten = useMemo(() => new Set(orte.map((o) => o.eltern).filter((s) => s !== null)), [orte]);
  const offen = useMemo(() => {
    if (text === ALLE) return new Set<unknown>(mitUnterorten);
    try {
      const wert: unknown = JSON.parse(text ?? "[]");
      return new Set(Array.isArray(wert) ? wert : []);
    } catch {
      return new Set<unknown>();
    }
  }, [text, mitUnterorten]);
  // Räume stehen immer offen; klappen lassen sich die Lagerorte.
  const klappbar = orte.filter((o) => o.art === "lagerort" && mitUnterorten.has(o.schluessel)).map((o) => o.schluessel);
  const alleOffen = klappbar.every((s) => offen.has(s));

  function setze(neu: unknown[]) {
    try {
      window.sessionStorage.setItem(SPEICHER, JSON.stringify(neu));
    } catch {
      return;
    }
    window.dispatchEvent(new Event(EREIGNIS));
  }

  const nachSchluessel = new Map(orte.map((o) => [o.schluessel, o]));
  const istSichtbar = (o: OrtEintrag): boolean => {
    const eltern = o.eltern ? nachSchluessel.get(o.eltern) : undefined;
    return !eltern || ((eltern.art === "raum" || offen.has(eltern.schluessel)) && istSichtbar(eltern));
  };

  return (
    <>
      {klappbar.length > 0 && (
        <div className="-mt-4 mb-3">
          <Button variante="geist" groesse="klein" className="-ml-3" onClick={() => setze(alleOffen ? [] : klappbar)}>
            {alleOffen ? <ChevronsDownUp aria-hidden /> : <ChevronsUpDown aria-hidden />}
            {alleOffen ? "Alle zuklappen" : "Alle aufklappen"}
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-8">
        {standorte
          .filter((s) => orte.some((o) => o.standortId === s.id))
          .map((s) => (
            <section key={s.id} aria-label={s.name}>
              {standorte.length > 1 && <h2 className="mb-3 text-lg font-semibold tracking-tight">{s.name}</h2>}
              <div className="spalten-dicht">
                {orte
                  .filter((o) => o.art === "raum" && o.standortId === s.id)
                  .map((raum) => {
                    const drin = unterbaum(orte, raum.schluessel);
                    const darin = orte.filter((o) => o !== raum && drin.has(o.schluessel) && istSichtbar(o));
                    return (
                      <Karte key={raum.schluessel} className="overflow-hidden">
                        <OrtZeile ort={raum} raum />
                        {darin.length > 0 && (
                          <ul className="border-t border-rand py-1">
                            {darin.map((o) => (
                              <li key={o.schluessel} className="flex items-stretch" style={{ paddingLeft: `${(o.tiefe - 1) * 1.375}rem` }}>
                                {mitUnterorten.has(o.schluessel) ? (
                                  <button
                                    type="button"
                                    aria-expanded={offen.has(o.schluessel)}
                                    aria-label={`Orte in ${o.name}`}
                                    onClick={() => setze(offen.has(o.schluessel) ? [...offen].filter((x) => x !== o.schluessel) : [...offen, o.schluessel])}
                                    className="flex w-11 shrink-0 items-center justify-center text-gedaempft hover:text-text"
                                  >
                                    <ChevronRight className={cn("size-4 transition-transform", offen.has(o.schluessel) && "rotate-90")} aria-hidden />
                                  </button>
                                ) : (
                                  <span className="w-11 shrink-0" />
                                )}
                                <OrtZeile ort={o} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </Karte>
                    );
                  })}
              </div>
            </section>
          ))}
      </div>
    </>
  );
}

function OrtZeile({ ort, raum }: { ort: OrtEintrag; raum?: boolean }) {
  return (
    <Link href={ortAdresse(ort.schluessel)} className={cn("flex min-h-12 min-w-0 flex-1 items-center gap-3 py-1.5 pr-4 hover:bg-flaeche-2", raum ? "min-h-14 pl-4" : "rounded-l-lg pl-1")}>
      <OrtKachel ort={ort} />
      <span className={cn("min-w-0 flex-1 break-words", raum ? "font-semibold tracking-tight" : "font-medium")}>{ort.name}</span>
      <span className="text-sm text-gedaempft tabular-nums" title={`${ort.gesamt} Gegenstände, samt Unterorten`}>
        <span className="sr-only">Gegenstände: </span>
        {ort.gesamt}
      </span>
    </Link>
  );
}
