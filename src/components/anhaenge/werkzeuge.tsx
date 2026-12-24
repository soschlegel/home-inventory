"use client";

import { anhangAendern, anhangLoeschen } from "@/app/(app)/attachments/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { ANHANG_ARTEN, istBild, type AnhangAnzeige } from "@/lib/anhang";

/** Titel und Art ändern; löschen nur für Administratoren. */
export function AnhangWerkzeuge({ a, verwalten }: { a: AnhangAnzeige; verwalten: boolean }) {
  return (
    <>
      <FormularDialog
        knopf="Titel und Art ändern"
        nurIcon
        icon="stift"
        knopfVariante="geist"
        titel={istBild(a.mimeTyp) ? "Foto bearbeiten" : "Dokument bearbeiten"}
        beschreibung={a.dateiname}
        aktion={anhangAendern}
        felder={[
          { name: "titel", beschriftung: "Titel", breit: true, platzhalter: "z. B. Typenschild" },
          {
            name: "art",
            beschriftung: "Art",
            typ: "auswahl",
            hinweis: istBild(a.mimeTyp) ? "Alles außer „Foto“ steht bei den Dokumenten." : undefined,
            optionen: Object.entries(ANHANG_ARTEN).flatMap(([wert, text]) => (wert === "FOTO" && !istBild(a.mimeTyp) ? [] : [{ wert, text }])),
          },
        ]}
        werte={{ titel: a.titel ?? "", art: a.art }}
        versteckt={{ id: a.id, baseVersion: String(a.version) }}
      />
      {verwalten && <LoeschenDialog nurIcon aktion={anhangLoeschen} id={a.id} was={istBild(a.mimeTyp) ? "Foto" : "Dokument"} text={`${a.titel ? `„${a.titel}“ (${a.dateiname})` : `„${a.dateiname}“`} lässt sich danach nicht zurückholen.`} />}
    </>
  );
}
