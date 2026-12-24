import type { Metadata } from "next";
import type { ReactNode } from "react";
import { GruppenSuche, GruppeZusammenlegen } from "@/components/bestand/gruppen-pflege";
import { Seitenwahl } from "@/components/bestand/seitenwahl";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import type { Aktion, FeldDefinition } from "@/components/formular/typen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { farbKlassen } from "@/components/ui/farbe";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Symbol } from "@/components/ui/symbol";
import { cn } from "@/lib/cn";
import { mengeFuerEingabe, zeigeMenge } from "@/lib/menge";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { listeGeschaefte } from "@/server/dienste/geschaefte";
import { ladeFormularListen } from "@/server/dienste/gegenstaende";
import { ladeListen, listeGruppen } from "@/server/dienste/listen";
import { listeStandorte } from "@/server/dienste/standorte";
import {
  artAendern, artAnlegen, artLoeschen, einheitAendern, einheitAnlegen, einheitLoeschen, geschaeftAendern, geschaeftAnlegen, geschaeftLoeschen, gruppeAendern, gruppeAnlegen, gruppeLoeschen, standortAendern, standortAnlegen, standortLoeschen,
} from "./aktionen";

export const metadata: Metadata = { title: "Listen" };

const NAME: FeldDefinition = { name: "name", beschriftung: "Name", pflicht: true, breit: true };

const anzahl = (n: number, eins: string, viele: string) => (n === 0 ? "unbenutzt" : `${n} ${n === 1 ? eins : viele}`);

interface Eintrag {
  id: string;
  version: number;
  name: string;
  zusatz: string;
  bild?: ReactNode;
  werte: Record<string, string>;
  /** Weitere Knöpfe der Zeile */
  aktionen?: ReactNode;
  /** Nur Unbenutztes lässt sich löschen. */
  loeschbar: boolean;
}

export default async function ListenSeite({ searchParams }: PageProps<"/settings/lists">) {
  const akteur = await akteurFuerSeite();
  const { group, page: seite, unused } = await searchParams;
  const suche = typeof group === "string" ? group : "";
  const nurUnbenutzte = unused === "yes";
  const [{ einheiten, arten }, gruppen, geschaefte, standorte, { gruppen: alleGruppen }] = await Promise.all([
    ladeListen(akteur),
    listeGruppen(akteur, { suche, seite, nurUnbenutzte }),
    listeGeschaefte(akteur),
    listeStandorte(akteur),
    ladeFormularListen(akteur),
  ]);
  const adresse = (s: number) => {
    const p = new URLSearchParams([...(suche ? [["group", suche]] : []), ...(nurUnbenutzte ? [["unused", "yes"]] : []), ...(s > 1 ? [["page", String(s)]] : [])]);
    return `/settings/lists${p.size > 0 ? `?${p}` : ""}`;
  };
  const rechte = { schreiben: darfSchreiben(akteur), verwalten: darfVerwalten(akteur) };
  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Einstellungen", href: "/settings" }, { text: "Listen" }]} />}
        titel="Listen"
        beschreibung="Was beim Erfassen zur Auswahl steht."
      />
      <div className="spalten-dicht">
        <Liste
          titel="Artikelgruppen"
          beschreibung="Sorten, die sich gegenseitig ersetzen, z. B. Milch A und Milch B. Ihr Bestand zählt zusammen."
          was="Artikelgruppe"
          felder={[NAME, { name: "mindestbestand", beschriftung: "Mindestbestand", typ: "zahl", hinweis: "Für alle Gegenstände der Gruppe zusammen." }]}
          anlegen={gruppeAnlegen}
          aendern={gruppeAendern}
          loeschen={gruppeLoeschen}
          rechte={rechte}
          leer={gruppen.insgesamt > 0 ? "Keine Gruppe passt dazu." : undefined}
          kopf={gruppen.insgesamt > 0 && <GruppenSuche unbenutzt={gruppen.unbenutzt} insgesamt={gruppen.insgesamt} />}
          fuss={<Seitenwahl {...gruppen} adresse={adresse} />}
          eintraege={gruppen.eintraege.map((g) => ({
            ...g,
            zusatz: [anzahl(g.verwendet, "Gegenstand", "Gegenstände"), g.mindestbestand && `mindestens ${zeigeMenge(g.mindestbestand, null)}`].filter(Boolean).join(" · "),
            aktionen: rechte.verwalten && gruppen.insgesamt > 1 && <GruppeZusammenlegen gruppe={g} gruppen={alleGruppen} />,
            werte: { name: g.name, mindestbestand: g.mindestbestand ? mengeFuerEingabe(g.mindestbestand) : "" },
            loeschbar: g.verwendet === 0,
          }))}
        />
        <Liste
          titel="Geschäfte"
          beschreibung="In dieser Reihenfolge stehen sie auf der Einkaufsliste."
          was="Geschäft"
          felder={[NAME, { name: "reihenfolge", beschriftung: "Platz in der Reihenfolge", typ: "zahl", hinweis: "Leer: ans Ende." }]}
          anlegen={geschaeftAnlegen}
          aendern={geschaeftAendern}
          loeschen={geschaeftLoeschen}
          rechte={rechte}
          eintraege={geschaefte.map((g) => ({
            ...g,
            zusatz: g.gegenstaende === 0 && !g.unbenutzt ? "ohne Gegenstände" : anzahl(g.gegenstaende, "Gegenstand", "Gegenstände"),
            werte: { name: g.name, reihenfolge: String(g.reihenfolge) },
            loeschbar: g.unbenutzt,
          }))}
        />
        <Liste
          titel="Lagerort-Arten"
          beschreibung="Symbol und Farbe zeigen in jeder Liste, was für ein Ort es ist."
          was="Lagerort-Art"
          felder={[NAME, { name: "symbol", beschriftung: "Symbol", typ: "symbol" }, { name: "farbe", beschriftung: "Farbe", typ: "farbe" }]}
          anlegen={artAnlegen}
          aendern={artAendern}
          loeschen={artLoeschen}
          rechte={rechte}
          eintraege={arten.map((a) => ({
            ...a,
            zusatz: anzahl(a.verwendet, "Lagerort", "Lagerorte"),
            bild: (
              <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", farbKlassen(a.farbe))}>
                <Symbol name={a.symbol} className="size-[1.125rem]" />
              </span>
            ),
            werte: { name: a.name, symbol: a.symbol ?? "", farbe: a.farbe ?? "" },
            loeschbar: a.verwendet === 0,
          }))}
        />
        <Liste
          titel="Einheiten"
          was="Einheit"
          felder={[
            { ...NAME, breit: false },
            { name: "mehrzahl", beschriftung: "Mehrzahl", hinweis: "Nur wenn sie anders lautet, z. B. Dosen." },
          ]}
          anlegen={einheitAnlegen}
          aendern={einheitAendern}
          loeschen={einheitLoeschen}
          rechte={rechte}
          eintraege={einheiten.map((e) => ({
            ...e,
            zusatz: [e.mehrzahl && `Mehrzahl: ${e.mehrzahl}`, anzahl(e.verwendet, "Gegenstand", "Gegenstände")].filter(Boolean).join(" · "),
            werte: { name: e.name, mehrzahl: e.mehrzahl ?? "" },
            loeschbar: e.verwendet === 0,
          }))}
        />
        <Liste
          titel="Standorte"
          beschreibung="Ein zweiter lohnt sich erst für einen weiteren Haushalt, etwa ein Ferienhaus."
          was="Standort"
          felder={[NAME]}
          anlegen={standortAnlegen}
          aendern={standortAendern}
          loeschen={standortLoeschen}
          rechte={rechte}
          eintraege={standorte.map((s) => ({
            ...s,
            zusatz: s.raeume === 0 ? "ohne Räume" : anzahl(s.raeume, "Raum", "Räume"),
            werte: { name: s.name },
            loeschbar: s.raeume === 0 && standorte.length > 1,
          }))}
        />
      </div>
    </>
  );
}

function Liste({ titel, beschreibung, was, felder, eintraege, anlegen, aendern, loeschen, rechte, kopf, fuss, leer = "Noch keine" }: {
  titel: string;
  beschreibung?: string;
  was: string;
  felder: FeldDefinition[];
  eintraege: Eintrag[];
  anlegen: Aktion;
  aendern: Aktion;
  loeschen: Aktion;
  rechte: { schreiben: boolean; verwalten: boolean };
  kopf?: ReactNode;
  fuss?: ReactNode;
  leer?: string;
}) {
  return (
    <Karte>
      <KarteKopf titel={titel} aktionen={rechte.schreiben && <FormularDialog knopf="Anlegen" icon="plus" titel={`${was} anlegen`} aktion={anlegen} felder={felder} absenden="Anlegen" rueckmeldung="Angelegt" />} />
      {beschreibung && <p className="lesebreite px-5 pt-1 text-sm text-gedaempft">{beschreibung}</p>}
      {kopf && <div className="px-5 pt-3">{kopf}</div>}
      {eintraege.length === 0 ? (
        <p className="px-5 pt-3 pb-5 text-sm text-gedaempft">{leer}</p>
      ) : (
        <ul className="mt-3 divide-y divide-rand border-t border-rand">
          {eintraege.map((e) => (
            <li key={e.id} className="flex min-h-14 items-center gap-3 py-1.5 pr-3 pl-5">
              {e.bild}
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{e.name}</span>
                <span className="block text-sm text-gedaempft">{e.zusatz}</span>
              </span>
              <span className="flex shrink-0">
                {e.aktionen}
                {rechte.verwalten && e.loeschbar && <LoeschenDialog aktion={loeschen} id={e.id} was={`„${e.name}“`} nurIcon />}
                {rechte.schreiben && (
                  <FormularDialog
                    knopf={`„${e.name}“ bearbeiten`}
                    icon="stift"
                    nurIcon
                    knopfVariante="geist"
                    titel={`${was} bearbeiten`}
                    aktion={aendern}
                    felder={felder}
                    werte={e.werte}
                    versteckt={{ id: e.id, baseVersion: String(e.version) }}
                  />
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {fuss && <div className="px-5 pb-4 empty:hidden">{fuss}</div>}
    </Karte>
  );
}
