import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoeschenKnopf } from "@/components/bestand/aktions-knopf";
import { OrtAnsicht } from "@/components/bestand/ort-ansicht";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { ortSchluessel } from "@/lib/ort";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { ladeOrte } from "@/server/dienste/lagerorte";
import { ladeRaum } from "@/server/dienste/raeume";
import { raumAendern, raumLoeschen } from "../../locations/aktionen";

export async function generateMetadata({ params }: PageProps<"/rooms/[id]">): Promise<Metadata> {
  const akteur = await akteurFuerSeite();
  return { title: (await oder404(ladeRaum(akteur, (await params).id))).name };
}

export default async function RaumSeite({ params, searchParams }: PageProps<"/rooms/[id]">) {
  const akteur = await akteurFuerSeite();
  const { id } = await params;
  const [raum, daten] = await Promise.all([oder404(ladeRaum(akteur, id)), ladeOrte(akteur)]);
  const ort = daten.orte.find((o) => o.schluessel === ortSchluessel("raum", id)) ?? notFound();
  const felder: FeldDefinition[] = [
    { name: "name", beschriftung: "Name", pflicht: true },
    { name: "etage", beschriftung: "Etage", platzhalter: "z. B. Untergeschoss" },
    ...(daten.standorte.length > 1 ? [{ name: "standortId", beschriftung: "Standort", typ: "auswahl" as const, breit: true, optionen: daten.standorte.map((s) => ({ wert: s.id, text: s.name })) }] : []),
    { name: "symbol", beschriftung: "Symbol", typ: "symbol" },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
  return (
    <OrtAnsicht
      akteur={akteur}
      daten={daten}
      ort={ort}
      untertitel={raum.etage ?? ""}
      notiz={raum.notiz}
      parameter={await searchParams}
      aktionen={
        <>
          <FormularDialog
            knopf="Raum bearbeiten"
            icon="stift"
            nurIcon
            knopfVariante="geist"
            titel="Raum bearbeiten"
            aktion={raumAendern}
            felder={felder}
            werte={{ name: raum.name, etage: raum.etage ?? "", standortId: raum.standortId, symbol: raum.symbol ?? "", notiz: raum.notiz ?? "" }}
            versteckt={{ id, baseVersion: String(raum.version) }}
          />
          {darfVerwalten(akteur) && (
            <LoeschenKnopf was={`„${raum.name}“`} text="Das geht nur, wenn der Raum leer ist, und lässt sich nicht rückgängig machen." loeschen={raumLoeschen.bind(null, id)} danach="/locations" />
          )}
        </>
      }
    />
  );
}
