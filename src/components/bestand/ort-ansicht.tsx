// Seite eines Raums oder Lagerorts: Unterorte und Inhalt. Server-Baustein; die Seiten prüfen die Anmeldung und laden die Angaben.

import { PackageOpen } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AnhaengeBlock, NurHinzufuegen } from "@/components/anhaenge/anhaenge";
import { mitBildern, Vorschaubild } from "@/components/anhaenge/vorschaubild";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { ausAdresse, INHALT_WERTE } from "@/lib/adress-werte";
import { anhangOrt, type AnhangAnzeige } from "@/lib/anhang";
import { cn } from "@/lib/cn";
import { heuteInBerlin } from "@/lib/datum";
import { zeigeMenge } from "@/lib/menge";
import { ortAdresse, ortParameter, type OrtDaten, type OrtEintrag, type OrtZiel } from "@/lib/ort";
import type { Akteur } from "@/server/access/regeln";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { ladeInhalt } from "@/server/dienste/lagerorte";
import { HierAblegen } from "./hier-ablegen";
import { Hinweise } from "./hinweise";
import { LagerorteAnlegen } from "./lagerorte-anlegen";
import { OrtKachel, OrtPfad } from "./ort-anzeige";
import { OrteAnbieter } from "./orte-kontext";
import { Seitenwahl } from "./seitenwahl";
import { Umlagern } from "./umlagern";

export async function OrtAnsicht({ akteur, daten, ort, untertitel, notiz, anhaenge, aktionen, parameter }: {
  akteur: Akteur;
  daten: OrtDaten;
  ort: OrtEintrag;
  untertitel: string;
  notiz: string | null;
  /** nur Lagerorte haben welche */
  anhaenge?: AnhangAnzeige[];
  /** Bearbeiten, Umhängen, Löschen */
  aktionen: ReactNode;
  parameter: { content?: string | string[]; page?: string | string[] };
}) {
  const schreiben = darfSchreiben(akteur);
  const unterorte = daten.orte.filter((o) => o.eltern === ort.schluessel);
  // Liegt hier direkt nichts, zeigt die Seite gleich, was in den Unterorten ist.
  const umfang = ausAdresse(INHALT_WERTE, parameter.content);
  const samtUnterorten = unterorte.length > 0 && (umfang === "alles" || (umfang !== "hier" && ort.direkt === 0));
  const inhalt = await ladeInhalt(akteur, { art: ort.art, id: ort.id } satisfies OrtZiel, { samtUnterorten, seite: Number(parameter.page) });
  const adresse = (was: "hier" | "alles", seite = 1) => `${ortAdresse(ort.schluessel)}?content=${was === "alles" ? "all" : "here"}${seite > 1 ? `&page=${seite}` : ""}`;

  const kette: OrtEintrag[] = [];
  for (let o = daten.orte.find((e) => e.schluessel === ort.eltern); o; o = daten.orte.find((e) => e.schluessel === o?.eltern)) kette.unshift(o);
  const heute = heuteInBerlin();
  const mitAnhaengen = anhaenge !== undefined && anhaenge.length > 0;
  const linkeSpalte = unterorte.length > 0 || notiz !== null || mitAnhaengen;
  const bilder = mitBildern(inhalt.eintraege);

  return (
    <OrteAnbieter daten={daten}>
      <div className="mb-3">
        <Brotkrumen pfad={[{ text: "Orte", href: "/locations" }, ...kette.map((o) => ({ text: o.name, href: ortAdresse(o.schluessel) }))]} />
      </div>
      <header className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-4">
        <div className="flex min-w-52 flex-1 items-center gap-4 max-sm:gap-3">
          <OrtKachel ort={ort} gross />
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight break-words hyphens-auto sm:text-2xl">{ort.name}</h1>
            {untertitel && <p className="lesebreite text-sm text-gedaempft">{untertitel}</p>}
          </div>
        </div>
        {schreiben && (
          <>
            {/* Am Handy stehen die Symbole neben dem Namen (reicht der Platz nicht, darunter) und die Knöpfe darunter, sonst alles in einer Zeile. */}
            <div className="-mr-3 flex shrink-0 items-center lg:order-1 lg:mr-0">
              {anhaenge?.length === 0 && <NurHinzufuegen ort={anhangOrt("lagerort", ort.id)} ortName={ort.name} />}
              {aktionen}
            </div>
            <div className="flex gap-2 max-lg:w-full">
              <HierAblegen ziel={ort.schluessel} zielName={ort.name} />
              <LagerorteAnlegen liegtIn={ort.schluessel} />
            </div>
          </>
        )}
      </header>

      <div className={cn("ort-raster", !linkeSpalte && "ort-raster-einspaltig")}>
        {linkeSpalte && (
          <div className="flex min-w-0 flex-col gap-6">
            {mitAnhaengen && <AnhaengeBlock ort={anhangOrt("lagerort", ort.id)} ortName={ort.name} anhaenge={anhaenge} schreiben={schreiben} verwalten={darfVerwalten(akteur)} />}
            {unterorte.length > 0 && (
              <Karte className="overflow-hidden">
                <h2 className="px-4 pt-4 pb-2 font-semibold tracking-tight">Darin</h2>
                <ul>
                  {unterorte.map((o) => (
                    <li key={o.schluessel}>
                      <Link href={ortAdresse(o.schluessel)} className="flex min-h-13 items-center gap-3 px-4 py-1.5 hover:bg-flaeche-2">
                        <OrtKachel ort={o} />
                        <span className="min-w-0 flex-1 font-medium break-words">{o.name}</span>
                        <span className="text-sm text-gedaempft tabular-nums">
                          <span className="sr-only">Gegenstände: </span>
                          {o.gesamt}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Karte>
            )}
            {notiz && (
              <Karte>
                <KarteKopf titel="Notiz" />
                <KarteInhalt className="lesebreite pt-2 text-sm break-words whitespace-pre-line">{notiz}</KarteInhalt>
              </Karte>
            )}
          </div>
        )}

        <section aria-labelledby="inhalt-titel" className="min-w-0">
          <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="inhalt-titel" className="font-semibold tracking-tight">
              Inhalt <span className="font-normal text-gedaempft tabular-nums">{inhalt.gesamt}</span>
            </h2>
            {unterorte.length > 0 && (
              <nav aria-label="Umfang des Inhalts" className="inline-flex rounded-lg border border-rand bg-flaeche-2 p-0.5 text-sm font-medium">
                {(["hier", "alles"] as const).map((was) => {
                  const gewaehlt = (was === "alles") === samtUnterorten;
                  return (
                    <Link key={was} href={adresse(was)} replace scroll={false} aria-current={gewaehlt ? "true" : undefined} className={cn("flex min-h-11 items-center rounded-md px-3 lg:pointer-fine:min-h-8", gewaehlt ? "bg-flaeche text-text shadow-karte" : "text-gedaempft hover:text-text")}>
                      {was === "hier" ? "Nur hier" : "Mit Unterorten"}
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>
          {inhalt.gesamt === 0 ? (
            <div className="rounded-xl border border-dashed border-rand-stark px-6 py-10 text-center">
              <PackageOpen className="mx-auto mb-3 size-6 text-gedaempft" aria-hidden />
              <p className="font-medium">{samtUnterorten || unterorte.length === 0 ? "Hier liegt noch nichts" : "Direkt hier liegt nichts"}</p>
              {schreiben && (
                <Link href={`/new?location=${encodeURIComponent(ortParameter(ort.schluessel))}`} className={cn(buttonKlassen("sekundaer"), "mt-4")}>
                  Neuen Gegenstand hier erfassen
                </Link>
              )}
            </div>
          ) : (
            <Karte>
              <ul className="liste-spalten">
                {inhalt.eintraege.map((e) => (
                  <li key={e.exemplarId} className="relative flex min-w-0 items-center gap-3 py-2 pr-2 pl-4 hover:bg-flaeche-2">
                    {bilder && <Vorschaubild id={e.bild} />}
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <Link href={`/items/${encodeURIComponent(e.gegenstandId)}`} className="line-clamp-2 font-medium break-words after:absolute after:inset-0">
                        {e.name}
                      </Link>
                      {samtUnterorten && e.ort.schluessel !== ort.schluessel && (
                        <OrtPfad ort={{ ...e.ort, pfad: e.ort.pfad.slice(ort.pfad.length) }} className="text-sm" />
                      )}
                      {e.seriennummer && <span className="truncate text-xs text-gedaempft">Nr. {e.seriennummer}</span>}
                      <Hinweise ablauf={e.ablauf} verliehenAn={e.verliehenAn ? [e.verliehenAn] : []} heute={heute} />
                    </div>
                    <span className="shrink-0 text-sm font-medium tabular-nums">{zeigeMenge(e.menge, e.einheit)}</span>
                    {schreiben && !e.verliehenAn ? (
                      <Umlagern nurIcon variante="geist" name={e.name} einheit={e.einheit} exemplar={{ id: e.exemplarId, version: e.version, menge: e.menge, teilbar: !e.seriennummer, ort: e.ort.schluessel }} />
                    ) : (
                      schreiben && <span className="w-11 shrink-0 lg:pointer-fine:w-9" />
                    )}
                  </li>
                ))}
              </ul>
            </Karte>
          )}
          <Seitenwahl gesamt={inhalt.gesamt} seite={inhalt.seite} jeSeite={inhalt.jeSeite} adresse={(seite) => adresse(samtUnterorten ? "alles" : "hier", seite)} />
        </section>
      </div>
    </OrteAnbieter>
  );
}
