"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, type ButtonVariante } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DatenFormular, type DatenFormularProps } from "./daten-formular";

const ICONS = { plus: Plus, stift: Pencil, loeschen: Trash2 };

export interface FormularDialogProps extends Omit<DatenFormularProps, "onErfolg" | "onAbbrechen"> {
  knopf: string;
  knopfVariante?: ButtonVariante;
  icon?: keyof typeof ICONS;
  /** Nur das Symbol zeigen; `knopf` wird zur Beschriftung für Screenreader und zum Tooltip. */
  nurIcon?: boolean;
  titel: string;
  beschreibung?: ReactNode;
}

/** Knopf, der ein Formular im Popup öffnet; schließt nach Erfolg und meldet kurz, was geschehen ist. */
export function FormularDialog({ knopf, knopfVariante = "sekundaer", icon, nurIcon, titel, beschreibung, ...formular }: FormularDialogProps) {
  const [offen, setOffen] = useState(false);
  const Icon = icon ? ICONS[icon] : null;
  const schliessen = () => setOffen(false);
  return (
    <>
      <Button
        variante={knopfVariante}
        groesse={nurIcon ? "icon" : "klein"}
        aria-label={nurIcon ? knopf : undefined}
        title={nurIcon ? knopf : undefined}
        onClick={() => setOffen(true)}
      >
        {Icon && <Icon aria-hidden />}
        {!nurIcon && knopf}
      </Button>
      <Dialog offen={offen} onSchliessen={schliessen} titel={titel} beschreibung={beschreibung}>
        {offen && <DatenFormular {...formular} onErfolg={schliessen} onAbbrechen={schliessen} />}
      </Dialog>
    </>
  );
}

/** Löschen mit Rückfrage, einheitlich für alle Einträge. `was` steht im Titel: „Raum löschen?“ */
export function LoeschenDialog({ aktion, id, was, text, nurIcon }: { aktion: DatenFormularProps["aktion"]; id: string; was: string; text?: ReactNode; nurIcon?: boolean }) {
  return (
    <FormularDialog
      knopf={nurIcon ? `${was} löschen` : "Löschen"}
      nurIcon={nurIcon}
      knopfVariante="geist"
      icon="loeschen"
      titel={`${was} löschen?`}
      aktion={aktion}
      felder={[]}
      versteckt={{ id }}
      absenden="Löschen"
      absendenVariante="gefahr"
      rueckmeldung="Gelöscht"
      vorspann={<p className="text-gedaempft">{text ?? "Das lässt sich nicht rückgängig machen."}</p>}
    />
  );
}
