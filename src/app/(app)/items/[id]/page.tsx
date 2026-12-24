import { ExternalLink, PackageOpen, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AnhaengeBlock, Dokumente, Fotos } from "@/components/anhaenge/anhaenge";
import { LoeschenKnopf } from "@/components/bestand/aktions-knopf";
import { AusgebuchtZeile, ExemplarKarte } from "@/components/bestand/exemplar-karte";
import { EXEMPLAR_FELDER } from "@/components/bestand/exemplar-felder";
import { OrteAnbieter } from "@/components/bestand/orte-kontext";
import { EinkaufKarte } from "@/components/einkauf/einkauf-karte";
import { DetailFormular } from "@/components/formular/detail-formular";
import type { FeldDefinition } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Datenliste, type DatenEintrag } from "@/components/ui/datenliste";
import { Detailfeld, MitDetailfeld } from "@/components/ui/detailfeld";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { anhangOrt, zeigeAnzahl } from "@/lib/anhang";
import { cn } from "@/lib/cn";
import { VORWARN_TAGE, zeigeTag } from "@/lib/datum";
import { centFuerEingabe } from "@/lib/geld";
import { mengeFuerEingabe, zeigeMenge } from "@/lib/menge";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { ladeFormularListen, ladeGegenstand } from "@/server/dienste/gegenstaende";
import { ladeOrte } from "@/server/dienste/lagerorte";
import { exemplarAendern, exemplarLoeschen, gegenstandLoeschen } from "../aktionen";

export async function generateMetadata({ params }: PageProps<"/items/[id]">): Promise<Metadata> {
  const akteur = await akteurFuerSeite();
  return { title: (await oder404(ladeGegenstand(akteur, (await params).id))).name };
}

const FELDER: FeldDefinition[] = [
  { name: "menge", beschriftung: "Menge", typ: "zahl", pflicht: true },
  ...EXEMPLAR_FELDER,
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];

export default async function GegenstandSeite({ params, searchParams }: PageProps<"/items/[id]">) {
  const akteur = await akteurFuerSeite();
  const { id } = await params;
  const { detail } = await searchParams;
  const [g, daten, { geschaefte }] = await Promise.all([oder404(ladeGegenstand(akteur, id)), ladeOrte(akteur), ladeFormularListen(akteur)]);
  const schreiben = darfSchreiben(akteur);
  const verwalten = darfVerwalten(akteur);
  const offen = [...g.exemplare, ...g.ausgebucht].find((e) => e.id === detail);
  // Betrachter öffnen ein Exemplar nur, um seine Fotos und Dokumente zu sehen.
  const exemplar = offen && (schreiben || offen.anhaenge.length > 0) ? offen : undefined;
  const eigene = { ort: anhangOrt("gegenstand", id), ortName: g.name, anhaenge: g.anhaenge, schreiben, verwalten };
  const hatFotos = g.anhaenge.some((a) => a.art === "FOTO");
  const anhaengeGesamt = [g, ...g.exemplare, ...g.ausgebucht].reduce((summe, x) => summe + x.anhaenge.length, 0);
  const adresse = `/items/${encodeURIComponent(id)}`;

  const steckbrief: DatenEintrag[] = [
    g.gruppe && { titel: "Gruppe", wert: <Link href={`/items?group=${encodeURIComponent(g.gruppe.id)}`} className="text-akzent underline-offset-4 hover:underline">{g.gruppe.name}</Link> },
    g.mindestbestand && { titel: "Mindestbestand", wert: zeigeMenge(g.mindestbestand, g.einheit) },
    g.ablaufVorwarnTage !== null && g.ablaufVorwarnTage !== VORWARN_TAGE && { titel: "Warnen vor Ablauf", wert: g.ablaufVorwarnTage === 1 ? "1 Tag vorher" : `${g.ablaufVorwarnTage} Tage vorher` },
    g.barcode && { titel: "Barcode", wert: g.barcode },
    { titel: "Erfasst am", wert: zeigeTag(g.erfasstAm) },
    g.link && { titel: "Link", breit: true, wert: <Extern href={g.link} /> },
    g.notiz && { titel: "Notiz", wert: g.notiz, breit: true },
  ].filter((e) => typeof e === "object" && e !== null);

  return (
    <OrteAnbieter daten={daten}>
      <MitDetailfeld
        detail={
          exemplar && (
            <Detailfeld
              id={exemplar.id}
              titel={schreiben ? "Exemplar bearbeiten" : "Fotos und Dokumente"}
              untertitel={exemplar.ort.pfad.join(" › ")}
              aktionen={
                verwalten && (
                  <LoeschenKnopf
                    was="Exemplar"
                    text={`${zeigeMenge(exemplar.menge, g.einheit)} verschwinden endgültig, auch aus dem Verlauf${exemplar.anhaenge.length > 0 ? `, samt ${zeigeAnzahl(exemplar.anhaenge.length)}` : ""}. Verbrauchtes besser ausbuchen: Das lässt sich zurücknehmen.`}
                    loeschen={exemplarLoeschen.bind(null, exemplar.id)}
                    danach={adresse}
                  />
                )
              }
            >
              <AnhaengeBlock klein ort={anhangOrt("exemplar", exemplar.id)} ortName={`${g.name}, ${exemplar.ort.pfad.at(-1)}`} anhaenge={exemplar.anhaenge} schreiben={schreiben} verwalten={verwalten} />
              {schreiben && <hr className="my-5 border-rand" />}
              {schreiben && <DetailFormular
                aktion={exemplarAendern}
                felder={exemplar.verliehen || exemplar.ausgebuchtAm ? FELDER.filter((f) => f.name !== "menge") : FELDER}
                werte={{
                  menge: mengeFuerEingabe(exemplar.menge),
                  zustand: exemplar.zustand ?? "",
                  ablaufAm: exemplar.ablaufAm ?? "",
                  seriennummer: exemplar.seriennummer ?? "",
                  kaufdatum: exemplar.kaufdatum ?? "",
                  kaufpreisCent: exemplar.kaufpreisCent === null ? "" : centFuerEingabe(exemplar.kaufpreisCent),
                  garantieBis: exemplar.garantieBis ?? "",
                  kauflink: exemplar.kauflink ?? "",
                  notiz: exemplar.notiz ?? "",
                }}
                versteckt={{ id: exemplar.id, baseVersion: String(exemplar.version) }}
              />}
            </Detailfeld>
          )
        }
      >
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="mb-1">
              <Brotkrumen pfad={[{ text: "Gegenstände", href: "/items" }]} />
            </div>
            <h1 className="max-w-4xl text-2xl font-semibold tracking-tight break-words">{g.name}</h1>
            {g.beschreibung && <p className="lesebreite mt-1 break-words whitespace-pre-line text-gedaempft">{g.beschreibung}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {g.exemplare.length > 1 && (
                <span className="font-medium">
                  {zeigeMenge(g.bestand, g.einheit)} an {new Set(g.exemplare.map((e) => e.ort.schluessel)).size === 1 ? "einem Ort" : `${new Set(g.exemplare.map((e) => e.ort.schluessel)).size} Orten`}
                </span>
              )}
              {g.fehlbestaende.map((f) => (
                <Abzeichen key={f.art} ton="akzent" className="max-w-full whitespace-normal">
                  Nachkaufen: {f.art === "gruppe" ? `Gruppe „${f.name}“ hat ` : ""}
                  {zeigeMenge(f.bestand, f.einheit)} von mindestens {zeigeMenge(f.mindestbestand, null)}
                </Abzeichen>
              ))}
            </div>
          </div>
          {schreiben && (
            <div className="flex shrink-0 items-center gap-1">
              <Link href={`${adresse}/edit`} className={buttonKlassen("sekundaer")}>
                <Pencil aria-hidden />
                Bearbeiten
              </Link>
              {verwalten && (
                <LoeschenKnopf
                  was={`„${g.name}“`}
                  text={`${
                    g.exemplare.length > 0
                      ? `Es ${g.exemplare.length === 1 ? "ist noch 1 Exemplar" : `sind noch ${g.exemplare.length} Exemplare`} vorhanden (zusammen ${zeigeMenge(g.bestand, g.einheit)}). Alles wird mit gelöscht und lässt sich nicht zurückholen.`
                      : "Es ist nichts mehr davon da. Löschen lässt sich nicht rückgängig machen."
                  }${anhaengeGesamt > 0 ? ` Auch ${zeigeAnzahl(anhaengeGesamt)} (Fotos, Dokumente) ${anhaengeGesamt === 1 ? "geht" : "gehen"} verloren.` : ""}`}
                  absenden={g.exemplare.length > 0 ? `Mit ${g.exemplare.length === 1 ? "1 Exemplar" : `${g.exemplare.length} Exemplaren`} löschen` : "Löschen"}
                  loeschen={gegenstandLoeschen.bind(null, g.id, g.exemplare.length)}
                  danach="/items"
                />
              )}
            </div>
          )}
        </header>

        <div className="@container">
          {/* Am Handy: Fotos, Exemplare, Dokumente, Steckbrief. Daneben ist Platz: Exemplare links, alles andere rechts. */}
          <div className={cn("gegenstand-raster", hatFotos && "gegenstand-raster-fotos")}>
            {hatFotos && (
              <div className="min-w-0 [grid-area:fotos]">
                <Fotos {...eigene} />
              </div>
            )}
            <div className="flex min-w-0 flex-col gap-4 [grid-area:exemplare]">
              {g.exemplare.length > 0 ? (
                <Karte>
                  <ul className="divide-y divide-rand">
                    {g.exemplare.map((e) => (
                      <ExemplarKarte key={e.id} e={e} name={g.name} einheit={g.einheit} heute={g.heute} schreiben={schreiben} />
                    ))}
                  </ul>
                </Karte>
              ) : (
                <div className="rounded-xl border border-dashed border-rand-stark px-6 py-10 text-center">
                  <PackageOpen className="mx-auto mb-3 size-6 text-gedaempft" aria-hidden />
                  <p className="font-medium">Nichts mehr da</p>
                </div>
              )}
              {schreiben && (
                <Link href={`/new?item=${encodeURIComponent(g.id)}`} className={`${buttonKlassen("sekundaer")} self-start`}>
                  <Plus aria-hidden />
                  {g.exemplare.length > 0 ? "Weiteres Exemplar" : "Wieder etwas da"}
                </Link>
              )}
              {g.ausgebucht.length > 0 && (
                <details className="group rounded-xl border border-rand bg-flaeche shadow-karte" open={g.exemplare.length === 0}>
                  <summary className="flex min-h-12 items-center px-4 text-sm font-medium text-gedaempft hover:text-text sm:px-5">Ausgebucht ({g.ausgebucht.length})</summary>
                  <ul className="divide-y divide-rand border-t border-rand">
                    {g.ausgebucht.map((e) => (
                      <AusgebuchtZeile key={e.id} e={e} einheit={g.einheit} schreiben={schreiben} />
                    ))}
                  </ul>
                </details>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-6 [grid-area:rest]">
              <EinkaufKarte id={g.id} bei={g.geschaefte} geschaefte={geschaefte} aufListe={g.aufListe} noetig={g.fehlbestaende.length > 0} schreiben={schreiben} />
              <Dokumente {...eigene} />
              <Karte>
                <KarteKopf titel="Steckbrief" />
                <KarteInhalt className="pt-4">
                  <Datenliste eintraege={steckbrief} />
                </KarteInhalt>
              </Karte>
            </div>
          </div>
        </div>
      </MitDetailfeld>
    </OrteAnbieter>
  );
}

function Extern({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-full items-center gap-1.5 text-akzent underline-offset-4 hover:underline">
      <span className="truncate">{href.replace(/^https?:\/\/(www\.)?/, "")}</span>
      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
    </a>
  );
}
