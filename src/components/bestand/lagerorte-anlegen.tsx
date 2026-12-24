"use client";

import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { NeuerOrt } from "./neuer-ort";

/** Lagerorte in einem Raum oder Lagerort anlegen, auf Wunsch mehrere nacheinander. */
export function LagerorteAnlegen({ liegtIn }: { liegtIn: string }) {
  const [offen, setOffen] = useState(false);
  const [neue, setNeue] = useState<string[]>([]);
  const schliessen = () => {
    setOffen(false);
    setNeue([]);
  };
  return (
    <>
      <Button variante="sekundaer" onClick={() => setOffen(true)}>
        <Plus aria-hidden />
        Lagerort anlegen
      </Button>
      <Dialog offen={offen} onSchliessen={schliessen} titel="Lagerort anlegen">
        {offen && (
          <>
            <NeuerOrt
              liegtIn={liegtIn}
              mehrere
              onAbbrechen={schliessen}
              onAngelegt={(_, name, weiter) => {
                if (weiter) {
                  setNeue((alt) => [...alt, name]);
                  return;
                }
                zeigeRueckmeldung(`„${name}“ angelegt`);
                schliessen();
              }}
            />
            {neue.length > 0 && (
              <ul role="status" className="mt-4 flex flex-col gap-1 border-t border-rand pt-4">
                {neue.map((name, i) => (
                  <li key={i} className="flex items-center gap-2 font-medium">
                    <Check className="size-4 shrink-0 text-erfolg" aria-hidden />
                    <span className="min-w-0 break-words">{name}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Dialog>
    </>
  );
}
