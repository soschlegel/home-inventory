import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoeschenKnopf } from "@/components/bestand/aktions-knopf";
import { OrtAnsicht } from "@/components/bestand/ort-ansicht";
import { Umhaengen } from "@/components/bestand/umhaengen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { zeigeAnzahl } from "@/lib/anhang";
import { ortAdresse, ortSchluessel } from "@/lib/ort";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { ladeLagerort, ladeOrte } from "@/server/dienste/lagerorte";
import { lagerortAendern, lagerortLoeschen } from "../aktionen";

export async function generateMetadata({ params }: PageProps<"/locations/[id]">): Promise<Metadata> {
  const akteur = await akteurFuerSeite();
  return { title: (await oder404(ladeLagerort(akteur, (await params).id))).name };
}

export default async function LagerortSeite({ params, searchParams }: PageProps<"/locations/[id]">) {
  const akteur = await akteurFuerSeite();
  const { id } = await params;
  const [lagerort, daten] = await Promise.all([oder404(ladeLagerort(akteur, id)), ladeOrte(akteur)]);
  const ort = daten.orte.find((o) => o.schluessel === ortSchluessel("lagerort", id)) ?? notFound();
  const eltern = ort.eltern ?? "";
  return (
    <OrtAnsicht
      akteur={akteur}
      daten={daten}
      ort={ort}
      untertitel={[ort.artName, lagerort.beschreibung].filter(Boolean).join(" · ")}
      notiz={lagerort.notiz}
      anhaenge={lagerort.anhaenge}
      parameter={await searchParams}
      aktionen={
        <>
          <FormularDialog
            knopf="Lagerort bearbeiten"
            icon="stift"
            nurIcon
            knopfVariante="geist"
            titel="Lagerort bearbeiten"
            aktion={lagerortAendern}
            felder={[
              { name: "name", beschriftung: "Name", pflicht: true },
              { name: "artId", beschriftung: "Art", typ: "auswahl", leer: "Ohne Art", optionen: daten.arten.map((a) => ({ wert: a.id, text: a.name })) },
              { name: "beschreibung", beschriftung: "Beschreibung", breit: true, platzhalter: "z. B. links neben der Treppe" },
              { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
            ]}
            werte={{ name: lagerort.name, artId: lagerort.artId ?? "", beschreibung: lagerort.beschreibung ?? "", notiz: lagerort.notiz ?? "" }}
            versteckt={{ id, baseVersion: String(lagerort.version) }}
          />
          <Umhaengen id={id} version={lagerort.version} name={lagerort.name} aktuell={eltern} />
          {darfVerwalten(akteur) && (
            <LoeschenKnopf
              was={`„${lagerort.name}“`}
              text={`Das geht nur, wenn der Lagerort leer ist, und lässt sich nicht rückgängig machen.${lagerort.anhaenge.length > 0 ? ` ${zeigeAnzahl(lagerort.anhaenge.length)} (Fotos, Dokumente) ${lagerort.anhaenge.length === 1 ? "wird" : "werden"} mit gelöscht.` : ""}`}
              loeschen={lagerortLoeschen.bind(null, id)}
              danach={ortAdresse(eltern)}
            />
          )}
        </>
      }
    />
  );
}
