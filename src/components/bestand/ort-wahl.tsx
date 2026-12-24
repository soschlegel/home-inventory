"use client";

// „Ort wählen“: Suche, zuletzt benutzte Orte, der ganze Baum, „bei Person“ und „kein Ort“. Derselbe Baustein beim Erfassen,
// Umlagern und Umhängen.

import { ChevronRight, Plus } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SuchAbschnitt, SuchListe } from "@/components/ui/such-liste";
import { cn } from "@/lib/cn";
import { useLetzteOrte } from "@/lib/letzte-orte";
import { findeOrt, KEIN_ORT, personOrt, unterbaum, type OrtAnzeige, type OrtEintrag } from "@/lib/ort";
import { passt, suchWoerter } from "@/lib/suchtext";
import { NeuerOrt } from "./neuer-ort";
import { OrtKachel, OrtPfad } from "./ort-anzeige";
import { useOrte } from "./orte-kontext";

const LETZTE = 4;
/** Bis zu so vielen Orten steht der Baum gleich ganz offen. */
const BAUM_OFFEN_BIS = 12;

export interface OrtWahlProps {
  /** Schlüssel des jetzigen Orts: steht nicht unter den zuletzt benutzten und ist im Baum gesperrt */
  aktuell?: string;
  onWahl: (schluessel: string, name: string) => void;
  /** Nur Räume und Lagerorte, für das Umhängen eines Lagerorts */
  nurOrte?: boolean;
  /** Dieser Lagerort und alles darin steht nicht zur Wahl. */
  ohne?: string;
  gesperrt?: boolean;
}

export function OrtWahl({ aktuell, onWahl, nurOrte, ohne, gesperrt }: OrtWahlProps) {
  const daten = useOrte();
  const { personen, standorte } = daten;
  const [suche, setSuche] = useState("");
  const [neu, setNeu] = useState(false);
  const [offen, setOffen] = useState<ReadonlySet<string> | null>(null);

  const orte = useMemo(() => {
    const weg = ohne ? unterbaum(daten.orte, ohne) : null;
    return weg ? daten.orte.filter((o) => !weg.has(o.schluessel)) : daten.orte;
  }, [daten.orte, ohne]);
  const letzte = useLetzteOrte((s) => s !== aktuell && (nurOrte ? orte.some((o) => o.schluessel === s) : findeOrt(daten, s) !== null)).slice(0, LETZTE);

  const woerter = suchWoerter(suche);
  const treffer = woerter.length > 0 ? orte.filter((o) => passt(o.pfad.join(" "), woerter)) : null;
  // Wessen eigener Name passt, der steht vor dem, was nur darin liegt.
  treffer?.sort((a, b) => Number(woerter.some((w) => passt(b.name, [w]))) - Number(woerter.some((w) => passt(a.name, [w]))));
  const personenTreffer = nurOrte ? [] : personen.map(personOrt).filter((p) => woerter.length === 0 || passt(p.pfad[0], woerter));

  // Bis zum jetzigen Ort aufgeklappt, sonst nur die Räume
  const aufgeklappt = offen ?? new Set(orte.length <= BAUM_OFFEN_BIS ? orte.map((o) => o.schluessel) : vorfahren(orte, aktuell));
  const mitUnterorten = new Set(orte.map((o) => o.eltern));
  const sichtbar = orte.filter((o) => vorfahren(orte, o.schluessel).every((s) => aufgeklappt.has(s)));

  function klappe(schluessel: string) {
    const kopie = new Set(aufgeklappt);
    if (!kopie.delete(schluessel)) kopie.add(schluessel);
    setOffen(kopie);
  }

  if (neu) {
    return (
      <NeuerOrt
        name={suche.trim()}
        liegtIn={aktuell && orte.some((o) => o.schluessel === aktuell) ? aktuell : undefined}
        absenden="Anlegen und wählen"
        onAngelegt={onWahl}
        onAbbrechen={() => setNeu(false)}
      />
    );
  }

  const zeile = (ort: OrtAnzeige, zusatz?: ReactNode, name?: string) => (
    <button
      key={ort.schluessel}
      type="button"
      data-eintrag={ort.schluessel}
      disabled={gesperrt || ort.schluessel === aktuell}
      onClick={() => onWahl(ort.schluessel, name ?? ort.pfad.at(-1) ?? "")}
      className="flex min-h-12 w-full min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-flaeche-2 disabled:hover:bg-transparent"
    >
      <OrtKachel ort={ort} />
      <span className={cn("min-w-0 flex-1", ort.schluessel === aktuell && "opacity-60")}>
        <span className="block font-medium break-words">{name ?? ort.pfad.at(-1)}</span>
        {zusatz}
      </span>
      {ort.schluessel === aktuell && <span className="shrink-0 text-xs text-gedaempft">jetzt hier</span>}
    </button>
  );
  const mitPfad = (ort: OrtAnzeige) =>
    zeile(ort, ort.pfad.length > 1 && <OrtPfad ort={{ ...ort, schluessel: "raum:", pfad: ort.pfad.slice(0, -1) }} className="text-xs [&>span]:font-normal [&>span]:text-gedaempft" />);

  return (
    <SuchListe
      beschriftung="Ort suchen"
      suche={suche}
      onSuche={setSuche}
      fuss={
        <Button variante="geist" className="-ml-3 max-w-full" onClick={() => setNeu(true)} disabled={gesperrt}>
          <Plus aria-hidden />
          <span className="truncate">{suche.trim() ? `„${suche.trim()}“ neu anlegen` : "Neuen Ort anlegen"}</span>
        </Button>
      }
    >
        {treffer ? (
          <SuchAbschnitt titel={treffer.length + personenTreffer.length > 0 ? "Treffer" : "Kein Ort gefunden"}>
            {treffer.map(mitPfad)}
            {personenTreffer.map((p) => zeile(p))}
          </SuchAbschnitt>
        ) : (
          <>
            {letzte.length > 0 && <SuchAbschnitt titel="Zuletzt benutzt">{letzte.map((s) => mitPfad(findeOrt(daten, s)!))}</SuchAbschnitt>}
            {orte.length > 0 && (
              <SuchAbschnitt titel="Alle Orte">
                {sichtbar.map((o, i) => (
                  <div key={o.schluessel}>
                    {standorte.length > 1 && o.tiefe === 0 && o.standortId !== sichtbar.slice(0, i).findLast((v) => v.tiefe === 0)?.standortId && (
                      <p className="px-2 pt-2 pb-1 text-sm font-medium">{o.pfad[0]}</p>
                    )}
                    <div className="flex items-center" style={{ paddingLeft: `${o.tiefe * 1.25}rem` }}>
                      {mitUnterorten.has(o.schluessel) ? (
                        <button
                          type="button"
                          aria-expanded={aufgeklappt.has(o.schluessel)}
                          aria-label={`Orte in ${o.name}`}
                          onClick={() => klappe(o.schluessel)}
                          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text"
                        >
                          <ChevronRight className={cn("size-4 transition-transform", aufgeklappt.has(o.schluessel) && "rotate-90")} aria-hidden />
                        </button>
                      ) : (
                        <span className="w-11 shrink-0" />
                      )}
                      {zeile(o, undefined, o.name)}
                    </div>
                  </div>
                ))}
              </SuchAbschnitt>
            )}
            {!nurOrte && (
              <SuchAbschnitt titel="Nicht im Haus oder unbekannt">
                {personenTreffer.map((p) => zeile(p))}
                {zeile(KEIN_ORT)}
              </SuchAbschnitt>
            )}
          </>
        )}
    </SuchListe>
  );
}

/** Schlüssel aller Orte über diesem, ohne ihn selbst. */
function vorfahren(orte: OrtEintrag[], schluessel: string | undefined): string[] {
  const kette: string[] = [];
  let ort = orte.find((o) => o.schluessel === schluessel);
  while (ort?.eltern) {
    kette.push(ort.eltern);
    ort = orte.find((o) => o.schluessel === ort?.eltern);
  }
  return kette;
}
