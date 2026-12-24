"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Auswahl, type AuswahlOption } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { SuchAuswahl } from "@/components/ui/such-auswahl";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { cn } from "@/lib/cn";

/**
 * Suche, Filter und Sortierung der Gegenstandsliste. Alles steht in der Adresse: Zurück, Neuladen und Weitergeben behalten den
 * Stand. Am Handy stehen die Filter hinter einem Knopf.
 */
export function Filterleiste({ orte, gruppen }: { orte: AuswahlOption[]; gruppen: AuswahlOption[] }) {
  const router = useRouter();
  const parameter = useSearchParams();
  const [laedt, starte] = useTransition();
  const [auf, setAuf] = useState(false);
  const inAdresse = parameter.get("search") ?? "";
  const [suche, setSuche] = useState({ text: inAdresse, zu: inAdresse });
  // Ändert sich die Adresse von außen (Zurück, „Filter löschen“), folgt das Feld.
  const text = suche.zu === inAdresse ? suche.text : inAdresse;
  const uhr = useRef(0);
  useEffect(() => () => window.clearTimeout(uhr.current), []);

  function setze(name: string, wert: string) {
    // Aus der Adresse selbst, nicht aus `parameter`: Zwei schnelle Änderungen sollen sich nicht überschreiben.
    const neu = new URLSearchParams(window.location.search);
    if (wert) neu.set(name, wert);
    else neu.delete(name);
    neu.delete("page");
    starte(() => router.replace(`/items${neu.size > 0 ? `?${neu}` : ""}`, { scroll: false }));
  }

  function tippe(neu: string) {
    setSuche({ text: neu, zu: inAdresse });
    window.clearTimeout(uhr.current);
    uhr.current = window.setTimeout(() => {
      setSuche({ text: neu, zu: neu.trim() });
      setze("search", neu.trim());
    }, 250);
  }

  const filter = ["location", "group", "notice"].filter((n) => parameter.get(n)).length;
  return (
    <div role="search" aria-busy={laedt} className="tabellenbreite mb-4 flex flex-col gap-2">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gedaempft" aria-hidden />
          <Eingabefeld type="search" autoComplete="off" aria-label="Gegenstände durchsuchen" placeholder="Name, Ort oder Gruppe" value={text} onChange={(e) => tippe(e.target.value)} className="pl-9" />
        </div>
        <Button variante="sekundaer" className="md:hidden" aria-expanded={auf} aria-controls="filter" onClick={() => setAuf(!auf)}>
          <SlidersHorizontal aria-hidden />
          Filter{filter > 0 && ` (${filter})`}
        </Button>
      </div>
      <div id="filter" className={cn("grid gap-2 md:grid md:grid-cols-4", !auf && "hidden")}>
        <Auswahl aria-label="Ort" leer="Alle Orte" value={parameter.get("location") ?? ""} onChange={(e) => setze("location", e.target.value)} optionen={orte} />
        <SuchAuswahl beschriftung="Artikelgruppe" leer="Alle Gruppen" werte={parameter.get("group") ? [parameter.get("group")!] : []} onWerte={([wert = ""]) => setze("group", wert)} optionen={gruppen} />
        <Auswahl
          aria-label="Hinweis"
          leer="Alle Hinweise"
          value={parameter.get("notice") ?? ""}
          onChange={(e) => setze("notice", e.target.value)}
          optionen={[{ wert: "expiring", text: "Läuft ab" }, { wert: "restock", text: "Nachkaufen" }, { wert: "lent", text: "Verliehen" }]}
        />
        <Auswahl
          aria-label="Sortierung"
          leer={parameter.get("search") ? "Beste Treffer zuerst" : "Nach Name"}
          value={parameter.get("sort") ?? ""}
          onChange={(e) => setze("sort", e.target.value)}
          optionen={[
            ...(parameter.get("search") ? [{ wert: "name", text: "Nach Name" }] : []),
            { wert: "newest", text: "Zuletzt erfasst zuerst" },
            { wert: "expiry", text: "Nach Ablaufdatum" },
          ]}
        />
      </div>
      {(filter > 0 || inAdresse) && (
        <Button variante="geist" groesse="klein" className="-ml-2 self-start" onClick={() => starte(() => router.replace("/items", { scroll: false }))}>
          <X aria-hidden />
          Filter löschen
        </Button>
      )}
    </div>
  );
}
