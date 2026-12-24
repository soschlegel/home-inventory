import { MapPinned } from "lucide-react";
import type { Metadata } from "next";
import { OrteAnbieter } from "@/components/bestand/orte-kontext";
import { OrteBaum } from "@/components/bestand/orte-baum";
import { RaeumeAnlegen } from "@/components/bestand/raeume-anlegen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { ladeOrte } from "@/server/dienste/lagerorte";

export const metadata: Metadata = { title: "Orte" };

export default async function OrteSeite() {
  const akteur = await akteurFuerSeite();
  const daten = await ladeOrte(akteur);
  const schreiben = darfSchreiben(akteur);
  return (
    <OrteAnbieter daten={daten}>
      {/* Mit festem `key`: Das Popup bleibt offen, auch wenn der erste angelegte Raum die Seite umbaut. */}
      <Seitenkopf titel="Orte" beschreibung="Räume, Schränke, Regale und Kisten, so verschachtelt wie im Haus." aktionen={schreiben && <RaeumeAnlegen key="anlegen" />} />
      {daten.orte.length === 0 ? (
        <LeererZustand
          icon={MapPinned}
          titel="Noch keine Räume"
          text="Den Anfang macht ein Raum, etwa der Keller. Darin stehen dann Regale, darin Kisten."
        />
      ) : (
        <OrteBaum />
      )}
    </OrteAnbieter>
  );
}
