// Übersicht der Bausteine mit Beispieldaten, nur in der Entwicklung (`npm run dev`), ohne Menüpunkt. Dient zum Ansehen und
// als Muster für neue Seiten.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DatenFormular } from "@/components/formular/daten-formular";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Button } from "@/components/ui/button";
import { Datenliste } from "@/components/ui/datenliste";
import { Detailfeld, DetailLink, MitDetailfeld } from "@/components/ui/detailfeld";
import { farbKlassen } from "@/components/ui/farbe";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Symbol } from "@/components/ui/symbol";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { cn } from "@/lib/cn";
import { akteurFuerSeite } from "@/server/access/akteur";
import { beispielSpeichern } from "./aktionen";

export const metadata: Metadata = { title: "Bausteine" };

const ORTE = [
  { id: "regal", name: "Regal links", pfad: "Keller", art: "Regal", symbol: "shelving-unit", farbe: "blau", anzahl: 24 },
  { id: "kiste", name: "Kiste Weihnachten", pfad: "Keller › Regal links", art: "Kiste", symbol: "package", farbe: "orange", anzahl: 11 },
  { id: "werkzeug", name: "Werkzeugschrank", pfad: "Garage", art: "Schrank", symbol: "toolbox", farbe: "braun", anzahl: 57 },
  { id: "schublade", name: "Schublade mit Kabeln und Netzteilen", pfad: "Arbeitszimmer › Schreibtisch", art: "Schublade", symbol: "inbox", farbe: "violett", anzahl: 8 },
  { id: "vorrat", name: "Vorratsfach", pfad: "Küche › Hochschrank", art: "Fach", symbol: "rows-3", farbe: "tuerkis", anzahl: 32 },
];

const FELDER: FeldDefinition[] = [
  { name: "name", beschriftung: "Name", pflicht: true, breit: true },
  { name: "art", beschriftung: "Art", typ: "auswahl", leer: "Ohne Art", optionen: ["Schrank", "Regal", "Fach", "Schublade", "Kiste"].map((a) => ({ wert: a, text: a })) },
  { name: "seit", beschriftung: "Angelegt am", typ: "datum" },
  { name: "wert", beschriftung: "Wert in Euro", typ: "euro" },
  { name: "anzahl", beschriftung: "Anzahl", typ: "zahl" },
  { name: "symbol", beschriftung: "Symbol", typ: "symbol" },
  { name: "farbe", beschriftung: "Farbe", typ: "farbe" },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true, hinweis: "Nur für den eigenen Haushalt sichtbar." },
];

export default async function BausteineSeite({ searchParams }: PageProps<"/components">) {
  await akteurFuerSeite();
  if (process.env.NODE_ENV === "production") notFound();
  const { detail } = await searchParams;
  const ort = ORTE.find((o) => o.id === detail);

  return (
    <MitDetailfeld
      detail={
        ort && (
          <Detailfeld id={ort.id} titel={ort.name} untertitel={ort.pfad} aktionen={<LoeschenDialog aktion={beispielSpeichern} id={ort.id} was="Lagerort" nurIcon />}>
            <DatenFormular
              aktion={beispielSpeichern}
              felder={FELDER}
              werte={{ name: ort.name, art: ort.art, symbol: ort.symbol, farbe: ort.farbe, anzahl: String(ort.anzahl) }}
              versteckt={{ id: ort.id, baseVersion: "1" }}
            />
          </Detailfeld>
        )
      }
    >
      <Seitenkopf
        titel="Bausteine"
        beschreibung="Muster mit Beispieldaten, nur in der Entwicklung. Gespeichert wird nichts."
        aktionen={
          <FormularDialog
            knopf="Popup öffnen"
            icon="plus"
            knopfVariante="primaer"
            titel="Raum anlegen"
            aktion={beispielSpeichern}
            felder={[{ name: "name", beschriftung: "Name", pflicht: true, platzhalter: "z. B. Keller" }, { name: "etage", beschriftung: "Etage" }]}
            absenden="Anlegen"
            rueckmeldung="Angelegt"
          />
        }
      />
      <div className="flex flex-col gap-6">
        <Tabelle>
          <TabellenKopf>
            <tr>
              <KopfZelle>Lagerort</KopfZelle>
              <KopfZelle className="hidden @xl:table-cell">Art</KopfZelle>
              <KopfZelle rechts>Inhalt</KopfZelle>
            </tr>
          </TabellenKopf>
          <TabellenRumpf>
            {ORTE.map((o) => (
              <Zeile key={o.id} aktiv={o.id === ort?.id}>
                <Zelle>
                  <div className="flex items-center gap-3">
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", farbKlassen(o.farbe))}>
                      <Symbol name={o.symbol} className="size-[1.125rem]" />
                    </span>
                    <div className="min-w-0">
                      {/* Der Link füllt die ganze Zeile aus. */}
                      <DetailLink id={o.id} className="font-medium after:absolute after:inset-0">
                        {o.name}
                      </DetailLink>
                      <p className="text-xs text-gedaempft">{o.pfad}</p>
                    </div>
                  </div>
                </Zelle>
                <Zelle className="hidden @xl:table-cell">
                  <Abzeichen>{o.art}</Abzeichen>
                </Zelle>
                <Zelle rechts>{o.anzahl}</Zelle>
              </Zeile>
            ))}
          </TabellenRumpf>
        </Tabelle>
        <div className="raster-breit">
          <Karte>
            <KarteKopf titel="Datenliste und Abzeichen" />
            <KarteInhalt className="flex flex-col gap-5">
              <Datenliste
                eintraege={[
                  { titel: "Zustand", wert: "Gut" },
                  { titel: "Gekauft am", wert: "03.05.2024" },
                  { titel: "Kaufpreis", wert: "129,00 €" },
                  { titel: "Seriennummer", wert: null },
                  { titel: "Notiz", wert: "Akku hält nur noch halb so lange wie am Anfang.", breit: true },
                ]}
              />
              <div className="flex flex-wrap gap-2">
                <Abzeichen>Neutral</Abzeichen>
                <Abzeichen ton="akzent">Neu</Abzeichen>
                <Abzeichen ton="erfolg">Vorhanden</Abzeichen>
                <Abzeichen ton="warnung">Läuft ab</Abzeichen>
                <Abzeichen ton="fehler">Abgelaufen</Abzeichen>
              </div>
            </KarteInhalt>
          </Karte>
          <Karte>
            <KarteKopf titel="Knöpfe und Meldungen" />
            <KarteInhalt className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                <Button>Primär</Button>
                <Button variante="sekundaer">Sekundär</Button>
                <Button variante="geist">Leise</Button>
                <Button variante="gefahr">Löschen</Button>
              </div>
              <Meldung ton="hinweis">Dieses Exemplar ist verliehen.</Meldung>
              <Meldung>Der Raum kann nicht gelöscht werden: Es hängen noch 2 Lagerorte daran.</Meldung>
            </KarteInhalt>
          </Karte>
        </div>
      </div>
    </MitDetailfeld>
  );
}
