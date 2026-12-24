"use client";

import { Check, Plus } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { raumAnlegen } from "@/app/(app)/locations/aktionen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button, type ButtonVariante } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Symbol } from "@/components/ui/symbol";
import { merkeOrt } from "@/lib/letzte-orte";
import { ortSchluessel } from "@/lib/ort";
import { RAUM_VORSCHLAEGE, symbolZuRaum } from "@/lib/raum-vorschlaege";
import { useOrte } from "./orte-kontext";

/** Räume zügig nacheinander anlegen: übliche antippen, andere eintippen. Das Popup bleibt offen, bis alle da sind. */
export function RaeumeAnlegen({ variante = "primaer", knopf = "Räume anlegen" }: { variante?: ButtonVariante; knopf?: string }) {
  const { orte, standorte } = useOrte();
  const [offen, setOffen] = useState(false);
  const [name, setName] = useState("");
  const [standortId, setStandortId] = useState(standorte[0]?.id ?? "");
  const [fehler, setFehler] = useState<string | null>(null);
  const [neue, setNeue] = useState<{ id: string; name: string; symbol: string }[]>([]);
  const [laeuft, starte] = useTransition();
  const feld = useRef<HTMLInputElement>(null);
  /** Auch, was noch unterwegs ist: Ein Doppeltipp legt keinen zweiten an. */
  const angelegt = useRef(new Set<string>());
  const vorhanden = new Set(orte.filter((o) => o.art === "raum" && o.standortId === standortId).map((o) => o.name.toLowerCase()));
  const vorschlaege = RAUM_VORSCHLAEGE.filter((v) => !vorhanden.has(v.name.toLowerCase()) && !neue.some((n) => n.name === v.name));

  function anlegen(raum: string, symbol: string, getippt: boolean) {
    if (getippt) feld.current?.focus();
    if (!raum.trim()) {
      setFehler("Bitte einen Namen angeben.");
      return;
    }
    const kennung = `${standortId} ${raum.trim().toLowerCase()}`;
    if (vorhanden.has(raum.trim().toLowerCase()) || angelegt.current.has(kennung)) {
      if (getippt) setFehler(`„${raum.trim()}“ gibt es schon.`);
      return;
    }
    angelegt.current.add(kennung);
    if (getippt) setName("");
    starte(async () => {
      const ergebnis = await raumAnlegen({ name: raum, symbol, standortId });
      if (ergebnis.status === "fehler") {
        angelegt.current.delete(kennung);
        setFehler(ergebnis.feldFehler?.name ?? ergebnis.meldung);
        if (getippt) setName(raum);
        return;
      }
      setFehler(null);
      merkeOrt(ortSchluessel("raum", ergebnis.wert.id));
      setNeue((alt) => [...alt, { id: ergebnis.wert.id, name: raum.trim(), symbol }]);
    });
  }

  function schliessen() {
    setOffen(false);
    setNeue([]);
    // Was da ist, steht in `orte`; ein inzwischen gelöschter Raum darf wieder angelegt werden.
    angelegt.current.clear();
    setFehler(null);
    setName("");
  }

  return (
    <>
      <Button variante={variante} onClick={() => setOffen(true)}>
        <Plus aria-hidden />
        {knopf}
      </Button>
      <Dialog offen={offen} onSchliessen={schliessen} titel="Räume anlegen" nurAuswahl aktionen={<Button onClick={schliessen}>Fertig</Button>}>
        <div className="flex flex-col gap-5">
          {standorte.length > 1 && <Auswahl aria-label="Standort" value={standortId} onChange={(e) => setStandortId(e.target.value)} optionen={standorte.map((s) => ({ wert: s.id, text: s.name }))} />}
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              anlegen(name, symbolZuRaum(name), true);
            }}
            className="flex gap-2"
          >
            <Eingabefeld ref={feld} aria-label="Name des Raums" aria-invalid={fehler ? true : undefined} placeholder="Name, z. B. Hobbyraum" autoComplete="off" enterKeyHint="done" value={name} onChange={(e) => setName(e.target.value)} />
            <Button type="submit" variante="sekundaer">
              Anlegen
            </Button>
          </form>
          {fehler && (
            <p role="alert" className="-mt-3 text-xs font-medium text-fehler">
              {fehler}
            </p>
          )}
          {vorschlaege.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {vorschlaege.map((v) => (
                <Button key={v.name} variante="sekundaer" groesse="klein" onClick={() => anlegen(v.name, v.symbol, false)}>
                  <Symbol name={v.symbol} />
                  {v.name}
                </Button>
              ))}
            </div>
          )}
          <ul role="status" className="flex flex-col gap-1">
            {neue.map((r) => (
              <li key={r.id} className="flex items-center gap-2 font-medium">
                <Check className="size-4 shrink-0 text-erfolg" aria-hidden />
                <span className="min-w-0 break-words">{r.name}</span>
              </li>
            ))}
            {laeuft && <li className="text-gedaempft">Wird angelegt …</li>}
          </ul>
        </div>
      </Dialog>
    </>
  );
}
