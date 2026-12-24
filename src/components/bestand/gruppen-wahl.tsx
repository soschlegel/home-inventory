"use client";

// Artikelgruppe und Geschäfte wählen, mit Anlegen im selben Schritt.

import { useRef, useState } from "react";
import { geschaeftAnlegenSchnell, gruppeAnlegenSchnell } from "@/app/(app)/settings/lists/aktionen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { SuchAuswahl, type SuchAuswahlProps } from "@/components/ui/such-auswahl";
import { schlageGruppenVor } from "@/lib/gruppen-vorschlag";
import { merkeZuletzt, useZuletzt } from "@/lib/zuletzt";

const GRUPPEN = "letzte-gruppen";
export const GRUPPE_ERKLAERT = "Sorten, die sich gegenseitig ersetzen, z. B. Milch A und Milch B. Ihr Bestand zählt zusammen.";

type Verknuepfung = Pick<SuchAuswahlProps, "id" | "name" | "aria-describedby" | "aria-invalid">;

async function legeAn(aktion: typeof gruppeAnlegenSchnell, name: string): Promise<AuswahlOption | string> {
  const ergebnis = await aktion(name);
  return ergebnis.status === "ok" ? { wert: ergebnis.wert.id, text: name } : (ergebnis.feldFehler?.name ?? ergebnis.meldung);
}

/** Formularfeld für die Artikelgruppe. Schlägt Gruppen vor, die zum Feld `name` desselben Formulars passen. */
export function GruppenWahl({ optionen, vorgabe, nameVorgabe, ...rest }: Verknuepfung & { optionen: AuswahlOption[]; vorgabe: string; nameVorgabe?: string }) {
  const [wert, setWert] = useState(vorgabe);
  const [passend, setPassend] = useState<string[]>([]);
  const zuletzt = useZuletzt(GRUPPEN);
  const huelle = useRef<HTMLDivElement>(null);
  return (
    <div ref={huelle}>
      <SuchAuswahl
        {...rest}
        beschriftung="Artikelgruppe"
        leer="Keine"
        optionen={optionen}
        werte={wert ? [wert] : []}
        onWerte={([neu = ""]) => {
          setWert(neu);
          merkeZuletzt(GRUPPEN, neu);
        }}
        passend={{ titel: "Passt zum Namen", werte: passend }}
        zuletzt={zuletzt}
        onOeffnen={() => {
          const feld = huelle.current?.closest("form")?.elements.namedItem("name");
          const name = feld instanceof HTMLInputElement ? feld.value : (nameVorgabe ?? "");
          setPassend(schlageGruppenVor(name, optionen.map((o) => ({ ...o, name: o.text }))).map((o) => o.wert));
        }}
        onAnlegen={(name) => legeAn(gruppeAnlegenSchnell, name)}
      />
    </div>
  );
}

/** Mehrere Geschäfte wählen. */
export function GeschaefteWahl(props: Omit<SuchAuswahlProps, "beschriftung" | "leer" | "mehrfach" | "onAnlegen"> & { leer?: string }) {
  return <SuchAuswahl leer="Noch kein Geschäft" {...props} beschriftung="Geschäfte" mehrfach onAnlegen={(name) => legeAn(geschaeftAnlegenSchnell, name)} />;
}

/** `GeschaefteWahl` als Formularfeld. */
export function GeschaefteFeld({ vorgabe, ...rest }: Verknuepfung & { optionen: AuswahlOption[]; vorgabe: string }) {
  const [werte, setWerte] = useState(() => vorgabe.split(",").filter(Boolean));
  return <GeschaefteWahl {...rest} werte={werte} onWerte={setWerte} />;
}
