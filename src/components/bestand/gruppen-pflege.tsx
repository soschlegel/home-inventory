"use client";

import { Merge, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { gruppenZusammenlegen } from "@/app/(app)/settings/lists/aktionen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { SuchAuswahl } from "@/components/ui/such-auswahl";
import { cn } from "@/lib/cn";

/** Suche und „nur unbenutzte“ über der Liste der Artikelgruppen; beides steht in der Adresse. */
export function GruppenSuche({ insgesamt, unbenutzt }: { insgesamt: number; unbenutzt: number }) {
  const router = useRouter();
  const parameter = useSearchParams();
  const [text, setText] = useState(parameter.get("group") ?? "");
  const [laedt, starte] = useTransition();
  const uhr = useRef(0);
  useEffect(() => () => window.clearTimeout(uhr.current), []);
  const nurUnbenutzte = parameter.get("unused") === "yes";

  function setze(name: string, wert: string) {
    const neu = new URLSearchParams(window.location.search);
    if (wert) neu.set(name, wert);
    else neu.delete(name);
    neu.delete("page");
    starte(() => router.replace(`/settings/lists${neu.size > 0 ? `?${neu}` : ""}`, { scroll: false }));
  }
  return (
    <div role="search" aria-busy={laedt} className="flex flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gedaempft" aria-hidden />
        <Eingabefeld
          type="search"
          autoComplete="off"
          aria-label="Artikelgruppen durchsuchen"
          placeholder={`${insgesamt} ${insgesamt === 1 ? "Gruppe" : "Gruppen"} durchsuchen`}
          value={text}
          onChange={(e) => {
            const neu = e.target.value;
            setText(neu);
            window.clearTimeout(uhr.current);
            uhr.current = window.setTimeout(() => setze("group", neu.trim()), 250);
          }}
          className="pl-9"
        />
      </div>
      {(unbenutzt > 0 || nurUnbenutzte) && (
        <button
          type="button"
          aria-pressed={nurUnbenutzte}
          onClick={() => setze("unused", nurUnbenutzte ? "" : "yes")}
          className={cn("min-h-11 self-start rounded-full border px-4 text-sm font-medium lg:pointer-fine:min-h-9", nurUnbenutzte ? "border-akzent bg-akzent text-akzent-text" : "border-rand-stark hover:bg-flaeche-2")}
        >
          Nur unbenutzte ({unbenutzt})
        </button>
      )}
    </div>
  );
}

/** Doppelte Gruppe auflösen: Alles darin zieht in eine andere um. */
export function GruppeZusammenlegen({ gruppe, gruppen }: { gruppe: { id: string; name: string; verwendet: number }; gruppen: { id: string; name: string }[] }) {
  const [offen, setOffen] = useState(false);
  const [ziel, setZiel] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  const zielName = gruppen.find((g) => g.id === ziel)?.name;
  const schliesse = () => {
    setOffen(false);
    setZiel("");
    setFehler(null);
  };
  return (
    <>
      <Button variante="geist" groesse="icon" aria-label={`„${gruppe.name}“ mit einer anderen Gruppe zusammenlegen`} title="Zusammenlegen" onClick={() => setOffen(true)}>
        <Merge aria-hidden />
      </Button>
      <Dialog
        offen={offen}
        onSchliessen={schliesse}
        nurAuswahl
        titel={`„${gruppe.name}“ zusammenlegen`}
        aktionen={
          <>
            <Button variante="sekundaer" onClick={schliesse}>
              Abbrechen
            </Button>
            <Button
              variante="gefahr"
              disabled={!ziel || laeuft}
              onClick={() =>
                starte(async () => {
                  const ergebnis = await gruppenZusammenlegen(gruppe.id, ziel).catch(() => null);
                  if (ergebnis?.status !== "ok") {
                    setFehler(ergebnis?.status === "fehler" ? ergebnis.meldung : "Das hat nicht geklappt. Bitte erneut versuchen.");
                    return;
                  }
                  zeigeRueckmeldung(`„${gruppe.name}“ ist jetzt „${zielName}“`);
                  schliesse();
                })
              }
            >
              {laeuft ? "Bitte warten …" : "Zusammenlegen"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {fehler && <Meldung>{fehler}</Meldung>}
          <div className="flex flex-col gap-1.5">
            <span className="font-medium">Bleibende Gruppe</span>
            <SuchAuswahl
              beschriftung="Bleibende Gruppe"
              leer="Bitte wählen"
              optionen={gruppen.filter((g) => g.id !== gruppe.id).map((g) => ({ wert: g.id, text: g.name }))}
              werte={ziel ? [ziel] : []}
              onWerte={([wert = ""]) => {
                setZiel(wert);
                setFehler(null);
              }}
            />
          </div>
          {zielName && (
            <p className="text-gedaempft">
              {gruppe.verwendet === 0 ? "Darin ist kein Gegenstand." : `${gruppe.verwendet === 1 ? "1 Gegenstand gehört" : `${gruppe.verwendet} Gegenstände gehören`} danach zu „${zielName}“.`} „{gruppe.name}“ gibt es dann nicht mehr. Das lässt sich nicht rückgängig machen.
            </p>
          )}
        </div>
      </Dialog>
    </>
  );
}
