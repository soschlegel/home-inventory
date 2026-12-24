"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { Button, type ButtonVariante } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { Trash2 } from "lucide-react";

/** Löschen mit Rückfrage für einen Eintrag mit eigener Seite: Nach dem Löschen geht es zu `danach`. */
export function LoeschenKnopf({ was, text, absenden = "Löschen", danach, loeschen, variante = "geist" }: {
  /** Titel der Rückfrage: „{was} löschen?“ */
  was: string;
  text: ReactNode;
  absenden?: string;
  danach: string;
  loeschen: () => Promise<AktionsErgebnis>;
  variante?: ButtonVariante;
}) {
  const router = useRouter();
  const [offen, setOffen] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  const schliessen = () => {
    setOffen(false);
    setFehler(null);
  };
  return (
    <>
      <Button variante={variante} groesse="icon" aria-label={`${was} löschen`} title="Löschen" onClick={() => setOffen(true)}>
        <Trash2 aria-hidden />
      </Button>
      <Dialog
        offen={offen}
        onSchliessen={schliessen}
        titel={`${was} löschen?`}
        aktionen={
          fehler ? (
            <Button variante="sekundaer" onClick={schliessen}>
              Schließen
            </Button>
          ) : (
            <>
              <Button variante="sekundaer" onClick={schliessen} disabled={laeuft}>
                Abbrechen
              </Button>
              <Button
                variante="gefahr"
                disabled={laeuft}
                onClick={() =>
                  starte(async () => {
                    const ergebnis = await loeschen();
                    if (ergebnis.status === "fehler") {
                      setFehler(ergebnis.meldung);
                      return;
                    }
                    zeigeRueckmeldung("Gelöscht");
                    router.replace(danach);
                  })
                }
              >
                {laeuft ? "Bitte warten …" : absenden}
              </Button>
            </>
          )
        }
      >
        {fehler ? <Meldung>{fehler}</Meldung> : <div className="text-gedaempft">{text}</div>}
      </Dialog>
    </>
  );
}
