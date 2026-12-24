"use client";

import { Undo2 } from "lucide-react";
import { useState, useTransition } from "react";
import { einkaufZuruecknehmen } from "@/app/(app)/shopping/aktionen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";

export function EinkaufZuruecknehmen({ id }: { id: string }) {
  const [offen, setOffen] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  const schliesse = () => {
    setOffen(false);
    setFehler(null);
  };
  return (
    <>
      <Button variante="sekundaer" onClick={() => setOffen(true)}>
        <Undo2 aria-hidden />
        Zurücknehmen
      </Button>
      <Dialog
        offen={offen}
        onSchliessen={schliesse}
        titel="Einkauf zurücknehmen?"
        beschreibung={fehler ? undefined : "Mengen und Ablaufdaten stehen danach wieder wie vor dem Einbuchen, und die Einträge kommen auf die Einkaufsliste zurück."}
        aktionen={
          <>
            <Button variante="sekundaer" onClick={schliesse}>
              {fehler ? "Schließen" : "Abbrechen"}
            </Button>
            {!fehler && (
              <Button
                disabled={laeuft}
                onClick={() =>
                  starte(async () => {
                    const ergebnis = await einkaufZuruecknehmen(id).catch(() => null);
                    if (ergebnis?.status === "ok") {
                      schliesse();
                      zeigeRueckmeldung("Einkauf zurückgenommen");
                    } else setFehler(ergebnis?.status === "fehler" ? ergebnis.meldung : "Keine Verbindung. Bitte noch einmal versuchen.");
                  })
                }
              >
                {laeuft ? "Bitte warten …" : "Zurücknehmen"}
              </Button>
            )}
          </>
        }
      >
        {fehler && <Meldung>{fehler}</Meldung>}
      </Dialog>
    </>
  );
}
