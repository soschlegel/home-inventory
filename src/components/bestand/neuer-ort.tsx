"use client";

import { useId, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { lagerortAnlegen, raumAnlegen } from "@/app/(app)/locations/aktionen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { merkeOrt } from "@/lib/letzte-orte";
import { ortSchluessel } from "@/lib/ort";
import { symbolZuRaum } from "@/lib/raum-vorschlaege";
import { useOrte } from "./orte-kontext";

const RAUM = "neuer-raum";

/**
 * Lagerort oder Raum anlegen. Kein <form>: Der Baustein steht auch in Popups innerhalb anderer Formulare. Mit `mehrere` gibt es
 * „Anlegen und nächster“; Art und Platz bleiben dabei stehen.
 */
export function NeuerOrt({ name: vorgabe = "", liegtIn: platz, mehrere, absenden = "Anlegen", onAngelegt, onAbbrechen }: {
  name?: string;
  /** Vorgewählter Platz (Ortsschlüssel); ohne ihn steht nichts vorgewählt */
  liegtIn?: string;
  mehrere?: boolean;
  absenden?: string;
  /** `weiter`: Es soll gleich noch einer angelegt werden. */
  onAngelegt: (schluessel: string, name: string, weiter: boolean) => void;
  onAbbrechen: () => void;
}) {
  const { orte, arten } = useOrte();
  const [name, setName] = useState(vorgabe);
  const [liegtIn, setLiegtIn] = useState(platz ?? (orte.length === 0 ? RAUM : ""));
  const [artId, setArtId] = useState("");
  const [fehler, setFehler] = useState<{ meldung?: string; name?: string; liegtIn?: string }>({});
  const [laeuft, starte] = useTransition();
  const feld = useRef<HTMLDivElement>(null);
  const basis = useId();

  function anlegen(weiter: boolean) {
    if (laeuft) return;
    if (!name.trim() || !liegtIn) {
      setFehler({ name: name.trim() ? undefined : "Bitte einen Namen angeben.", liegtIn: liegtIn ? undefined : "Bitte wählen, wo er ist." });
      return;
    }
    starte(async () => {
      const raum = liegtIn === RAUM;
      const ergebnis = await (raum ? raumAnlegen({ name, symbol: symbolZuRaum(name) }) : lagerortAnlegen({ name, liegtIn, artId }));
      if (ergebnis.status === "fehler") {
        const am = ergebnis.feldFehler ?? {};
        setFehler({ name: am.name, liegtIn: am.liegtIn, meldung: am.name || am.liegtIn ? undefined : ergebnis.meldung });
        return;
      }
      setFehler({});
      const schluessel = ortSchluessel(raum ? "raum" : "lagerort", ergebnis.wert.id);
      merkeOrt(schluessel);
      onAngelegt(schluessel, name.trim(), weiter);
      if (weiter) {
        setName("");
        feld.current?.querySelector("input")?.focus();
      }
    });
  }

  function taste(e: KeyboardEvent) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || (e.target as Element).tagName !== "INPUT") return;
    // Sonst schickte die Eingabetaste ein umgebendes Formular ab.
    e.preventDefault();
    anlegen(mehrere ?? false);
  }

  return (
    <div className="flex flex-col gap-4" onKeyDown={taste}>
      {fehler.meldung && <Meldung>{fehler.meldung}</Meldung>}
      <div ref={feld}>
        <Formularfeld id={`${basis}-name`} beschriftung="Name" pflicht fehler={fehler.name}>
          <Eingabefeld autoFocus autoComplete="off" value={name} placeholder={liegtIn === RAUM ? "z. B. Keller" : "z. B. Kiste Weihnachten"} onChange={(e) => setName(e.target.value)} />
        </Formularfeld>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Formularfeld id={`${basis}-liegt-in`} beschriftung="Ist in" pflicht fehler={fehler.liegtIn}>
          <Auswahl
            value={liegtIn}
            leer="Bitte wählen"
            onChange={(e) => setLiegtIn(e.target.value)}
            optionen={[...orte.map((o) => ({ wert: o.schluessel, text: `${"\u2003".repeat(o.tiefe)}${o.name}` })), { wert: RAUM, text: "Nichts – ist selbst ein Raum" }]}
          />
        </Formularfeld>
        {liegtIn !== RAUM && (
          <Formularfeld id={`${basis}-art`} beschriftung="Art">
            <Auswahl value={artId} leer="Ohne Art" onChange={(e) => setArtId(e.target.value)} optionen={arten.map((a) => ({ wert: a.id, text: a.name }))} />
          </Formularfeld>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variante="geist" onClick={onAbbrechen} disabled={laeuft}>
          {mehrere ? "Schließen" : "Zurück"}
        </Button>
        {mehrere && (
          <Button variante="sekundaer" onClick={() => anlegen(true)} disabled={laeuft}>
            Anlegen und nächster
          </Button>
        )}
        <Button onClick={() => anlegen(false)} disabled={laeuft}>
          {laeuft ? "Bitte warten …" : absenden}
        </Button>
      </div>
    </div>
  );
}
