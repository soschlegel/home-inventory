import { Package, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { mitBildern, Vorschaubild } from "@/components/anhaenge/vorschaubild";
import { Filterleiste } from "@/components/bestand/filterleiste";
import { Hinweise } from "@/components/bestand/hinweise";
import { OrtPfad } from "@/components/bestand/ort-anzeige";
import { Seitenwahl } from "@/components/bestand/seitenwahl";
import { buttonKlassen } from "@/components/ui/button";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { ausAdresse, HINWEIS_WERTE, SORTIER_WERTE } from "@/lib/adress-werte";
import { heuteInBerlin } from "@/lib/datum";
import { zeigeMenge } from "@/lib/menge";
import { leseOrtParameter, ortParameter, ortSchluessel } from "@/lib/ort";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { ladeFormularListen, listeGegenstaende } from "@/server/dienste/gegenstaende";
import type { GegenstandKurz } from "@/server/dienste/intern/bestand";
import { ladeOrte } from "@/server/dienste/lagerorte";

export const metadata: Metadata = { title: "Gegenstände" };

const PARAMETER = ["search", "location", "group", "notice", "sort"] as const;

export default async function GegenstaendeSeite({ searchParams }: PageProps<"/items">) {
  const akteur = await akteurFuerSeite();
  const roh = await searchParams;
  const wert = (name: string) => (typeof roh[name] === "string" ? roh[name] : undefined);
  const ort = leseOrtParameter(wert("location") ?? "");
  const [liste, { gruppen }, { orte, personen }] = await Promise.all([
    listeGegenstaende(akteur, {
      suche: wert("search"),
      ort: ort === "" ? "ohne" : (ort ?? (wert("location") && "unbekannt")),
      gruppeId: wert("group"),
      hinweis: ausAdresse(HINWEIS_WERTE, wert("notice")),
      sortierung: ausAdresse(SORTIER_WERTE, wert("sort")),
      seite: Number(wert("page")),
    }),
    ladeFormularListen(akteur),
    ladeOrte(akteur),
  ]);
  const gefiltert = ["search", "location", "group", "notice"].some((n) => wert(n));
  const heute = heuteInBerlin();
  const bilder = mitBildern(liste.eintraege);

  const adresse = (seite: number) => {
    const p = new URLSearchParams(PARAMETER.flatMap((n) => (wert(n) ? [[n, wert(n)!]] : [])));
    if (seite > 1) p.set("page", String(seite));
    return `/items${p.size > 0 ? `?${p}` : ""}`;
  };

  if (liste.gesamt === 0 && !gefiltert) {
    return (
      <>
        <Seitenkopf titel="Gegenstände" />
        <LeererZustand
          icon={Package}
          titel="Noch keine Gegenstände"
          text="Vom Akkuschrauber bis zur Dose Tomaten: Was hier steht, findet sich später mit einer Eingabe wieder."
          aktion={
            darfSchreiben(akteur) && (
              <Link href="/new" className={buttonKlassen()}>
                Neu erfassen
              </Link>
            )
          }
        />
      </>
    );
  }

  return (
    <>
      <Seitenkopf
        titel="Gegenstände"
        beschreibung={gefiltert ? `${liste.gesamt} ${liste.gesamt === 1 ? "passt" : "passen"} zu den Filtern` : `${liste.gesamt} erfasst`}
      />
      <Filterleiste
        gruppen={gruppen.map((g) => ({ wert: g.id, text: g.name }))}
        orte={[
          ...orte.map((o) => ({ wert: ortParameter(o.schluessel), text: `${"\u2003".repeat(o.tiefe)}${o.name}` })),
          ...personen.map((p) => ({ wert: ortParameter(ortSchluessel("person", p.id)), text: `bei ${p.name}` })),
          { wert: ortParameter(""), text: "Ohne Ort" },
        ]}
      />
      {liste.gesamt === 0 ? (
        <LeererZustand
          icon={SearchX}
          titel="Nichts passt dazu"
          text="Mit weniger Wörtern oder ohne Filter findet sich vielleicht doch etwas."
          aktion={
            <Link href="/items" className={buttonKlassen("sekundaer")}>
              Alle Gegenstände zeigen
            </Link>
          }
        />
      ) : (
        <>
          <Tabelle className="table-fixed">
            <TabellenKopf>
              <tr>
                <KopfZelle className="@3xl:w-[34%]">Gegenstand</KopfZelle>
                <KopfZelle className="hidden @3xl:table-cell">Ort</KopfZelle>
                <KopfZelle className="hidden w-44 @5xl:table-cell">Gruppe</KopfZelle>
                <KopfZelle rechts className="w-32">Menge</KopfZelle>
              </tr>
            </TabellenKopf>
            <TabellenRumpf>
              {liste.eintraege.map((g) => (
                <Zeile key={g.id}>
                  <Zelle className="py-2.5">
                    <div className="flex min-w-0 items-start gap-3 @3xl:items-center">
                      {bilder && <Vorschaubild id={g.bild} />}
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        {/* Der Link füllt die ganze Zeile aus. */}
                        <Link href={`/items/${encodeURIComponent(g.id)}`} className="line-clamp-2 font-medium break-words after:absolute after:inset-0">
                          {g.name}
                        </Link>
                        <Orte g={g} className="@3xl:hidden" />
                        <Hinweise ablauf={g.ablauf} verliehenAn={g.verliehenAn} nachkaufen={g.nachkaufen} heute={heute} />
                      </div>
                    </div>
                  </Zelle>
                  <Zelle className="hidden py-2.5 @3xl:table-cell">
                    <Orte g={g} />
                  </Zelle>
                  <Zelle className="hidden truncate text-gedaempft @5xl:table-cell">{g.gruppe?.name}</Zelle>
                  <Zelle rechts className="font-medium">
                    {zeigeMenge(g.bestand, g.einheit)}
                  </Zelle>
                </Zeile>
              ))}
            </TabellenRumpf>
          </Tabelle>
          <Seitenwahl gesamt={liste.gesamt} seite={liste.seite} jeSeite={liste.jeSeite} adresse={adresse} />
        </>
      )}
    </>
  );
}

const ORTE_JE_ZEILE = 2;

function Orte({ g, className = "" }: { g: GegenstandKurz; className?: string }) {
  if (g.orte.length === 0) return <span className={`text-gedaempft ${className}`}>Nichts mehr da</span>;
  return (
    <span className={`flex min-w-0 flex-col gap-0.5 ${className}`}>
      {g.orte.slice(0, ORTE_JE_ZEILE).map(({ ort, menge }) => (
        <span key={ort.schluessel} className="flex min-w-0 items-baseline gap-2">
          <OrtPfad ort={ort} />
          {g.orte.length > 1 && <span className="shrink-0 text-xs text-gedaempft tabular-nums">{zeigeMenge(menge, null)}</span>}
        </span>
      ))}
      {g.orte.length > ORTE_JE_ZEILE && (
        <span className="text-xs text-gedaempft">
          und {g.orte.length - ORTE_JE_ZEILE} {g.orte.length - ORTE_JE_ZEILE === 1 ? "weiterer Ort" : "weitere Orte"}
        </span>
      )}
    </span>
  );
}
