"use client";

import { FolderInput } from "lucide-react";
import { useState, useTransition } from "react";
import { lagerortUmhaengen } from "@/app/(app)/locations/aktionen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { ortSchluessel } from "@/lib/ort";
import { OrtWahl } from "./ort-wahl";

/** Hängt einen Lagerort mit allem, was darin ist, an einen anderen Platz. */
export function Umhaengen({ id, version, name, aktuell }: { id: string; version: number; name: string; aktuell: string }) {
  const [offen, setOffen] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  const schliessen = () => {
    setOffen(false);
    setFehler(null);
  };
  return (
    <>
      <Button variante="geist" groesse="icon" aria-label={`${name} an einen anderen Platz hängen`} title="Umhängen" onClick={() => setOffen(true)}>
        <FolderInput aria-hidden />
      </Button>
      <Dialog offen={offen} onSchliessen={schliessen} titel={`Wohin mit „${name}“?`} beschreibung="Alles, was darin ist, kommt mit." nurAuswahl unten>
        {offen && (
          <div className="flex flex-col gap-4">
            {fehler && <Meldung>{fehler}</Meldung>}
            <OrtWahl
              nurOrte
              ohne={ortSchluessel("lagerort", id)}
              aktuell={aktuell}
              gesperrt={laeuft}
              onWahl={(ziel, zielName) =>
                starte(async () => {
                  const ergebnis = await lagerortUmhaengen(id, version, ziel);
                  if (ergebnis.status === "fehler") {
                    setFehler(ergebnis.meldung);
                    return;
                  }
                  zeigeRueckmeldung(`„${name}“ ist jetzt in „${zielName}“`);
                  schliessen();
                })
              }
            />
          </div>
        )}
      </Dialog>
    </>
  );
}
