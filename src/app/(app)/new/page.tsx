import type { Metadata } from "next";
import { Erfassen } from "@/components/bestand/erfassen";
import { OrteAnbieter } from "@/components/bestand/orte-kontext";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { findeOrt, leseOrtParameter } from "@/lib/ort";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { ladeFormularListen, ladeGegenstand } from "@/server/dienste/gegenstaende";
import { ladeOrte } from "@/server/dienste/lagerorte";

export const metadata: Metadata = { title: "Neu erfassen" };

export default async function NeuSeite({ searchParams }: PageProps<"/new">) {
  const akteur = await akteurFuerSeite();
  if (!darfSchreiben(akteur)) {
    return (
      <>
        <Seitenkopf titel="Neu erfassen" />
        <Meldung ton="hinweis">Erfassen ist ab der Rolle Bearbeiter möglich.</Meldung>
      </>
    );
  }
  const { name, location, item } = await searchParams;
  const ort = typeof location === "string" ? leseOrtParameter(location) : null;
  const [daten, listen, vorhanden] = await Promise.all([
    ladeOrte(akteur),
    ladeFormularListen(akteur),
    typeof item === "string" ? oder404(ladeGegenstand(akteur, item)) : null,
  ]);
  const vorgabe = {
    name: typeof name === "string" ? name : "",
    ort: ort !== null && findeOrt(daten, ort) ? ort : null,
    vorhanden: vorhanden && { id: vorhanden.id, name: vorhanden.name, einheit: vorhanden.einheit.name },
  };
  return (
    <OrteAnbieter daten={daten}>
      <Seitenkopf titel="Neu erfassen" />
      {/* Mit `key`: Ein Link mit anderer Vorgabe fängt neu an. */}
      <Erfassen key={JSON.stringify([vorgabe.name, vorgabe.ort, vorhanden?.id])} {...vorgabe} {...listen} />
    </OrteAnbieter>
  );
}
