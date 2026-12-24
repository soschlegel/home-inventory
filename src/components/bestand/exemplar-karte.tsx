"use client";

import { Archive, Paperclip, Pencil, Undo2 } from "lucide-react";
import { useTransition } from "react";
import { ausbuchen, zurueckholen } from "@/app/(app)/items/aktionen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Button, buttonKlassen } from "@/components/ui/button";
import { DetailLink } from "@/components/ui/detailfeld";
import { zeigeFehler, zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { zeigeAnzahl } from "@/lib/anhang";
import { zeigeTag } from "@/lib/datum";
import { zeigeCent } from "@/lib/geld";
import { vergleiche, zeigeMenge, type EinheitName } from "@/lib/menge";
import { ZUSTAENDE } from "@/lib/zustand";
import type { ExemplarDetail } from "@/server/dienste/gegenstaende";
import { AblaufAbzeichen } from "./hinweise";
import { MengeKnoepfe } from "./menge-knoepfe";
import { OrtKachel, OrtPfad } from "./ort-anzeige";
import { Umlagern } from "./umlagern";

/** Ein vorhandenes Exemplar: wo es liegt, wie viel, und was sich damit tun lässt. */
export function ExemplarKarte({ e, name, einheit, heute, schreiben }: { e: ExemplarDetail; name: string; einheit: EinheitName; heute: string; schreiben: boolean }) {
  const [laeuft, starte] = useTransition();

  function buche() {
    starte(async () => {
      const ergebnis = await ausbuchen(e.id, e.version);
      if (ergebnis.status === "fehler") {
        zeigeFehler(ergebnis.meldung);
        return;
      }
      zeigeRueckmeldung(`${zeigeMenge(e.menge, einheit)} ausgebucht`, {
        text: "Rückgängig",
        ausfuehren: async () => {
          const zurueck = await zurueckholen(e.id, ergebnis.wert.version);
          if (zurueck.status === "fehler") zeigeFehler(zurueck.meldung);
          else zeigeRueckmeldung("Zurückgeholt");
        },
      });
    });
  }

  const angaben = [
    e.zustand && ZUSTAENDE[e.zustand],
    e.seriennummer && `Nr. ${e.seriennummer}`,
    e.ablaufAm && !e.ablaufStand && `haltbar bis ${zeigeTag(e.ablaufAm)}`,
    e.kaufdatum && `gekauft am ${zeigeTag(e.kaufdatum)}`,
    e.kaufpreisCent !== null && zeigeCent(e.kaufpreisCent),
    e.garantieBis && `Garantie bis ${zeigeTag(e.garantieBis)}`,
  ].filter((a) => typeof a === "string");

  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-[1_1_15rem] items-center gap-3">
          <OrtKachel ort={e.ort} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <OrtPfad ort={e.ort} link />
            {(e.ablaufStand || e.verliehen) && (
              <span className="flex flex-wrap gap-1.5">
                {e.ablaufAm && e.ablaufStand && <AblaufAbzeichen ablauf={{ am: e.ablaufAm, stand: e.ablaufStand }} heute={heute} />}
                {e.verliehen && (
                  <Abzeichen className="max-w-full">
                    <span className="truncate">
                      Verliehen an {e.verliehen.an}
                      {e.verliehen.bis && ` bis ${zeigeTag(e.verliehen.bis)}`}
                    </span>
                  </Abzeichen>
                )}
              </span>
            )}
          </div>
        </div>
        {schreiben && !e.verliehen ? (
          <MengeKnoepfe exemplarId={e.id} menge={e.menge} einheit={einheit} />
        ) : (
          <span className="shrink-0 text-lg font-semibold tabular-nums">{zeigeMenge(e.menge, einheit)}</span>
        )}
      </div>
      {(angaben.length > 0 || e.notiz) && (
        <div className="lesebreite text-sm text-gedaempft">
          {angaben.length > 0 && <p className="break-words">{angaben.join(" · ")}</p>}
          {e.notiz && <p className="break-words whitespace-pre-line">{e.notiz}</p>}
          {e.kauflink && (
            <a href={e.kauflink} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-11 items-center text-akzent underline-offset-4 hover:underline lg:min-h-0">
              Zum Kauflink
            </a>
          )}
        </div>
      )}
      {e.anhaenge.length > 0 && <AnhangHinweis e={e} />}
      {schreiben && (
        <div className="-mb-1 flex flex-wrap items-center gap-2">
          {!e.verliehen && (
            <>
              <Umlagern exemplar={{ id: e.id, version: e.version, menge: e.menge, teilbar: !e.seriennummer, ort: e.ort.schluessel }} name={name} einheit={einheit} />
              <Button variante={vergleiche(e.menge, "0") === 0 ? "sekundaer" : "geist"} groesse="klein" disabled={laeuft} onClick={buche}>
                <Archive aria-hidden />
                Ausbuchen
              </Button>
            </>
          )}
          <DetailLink id={e.id} className={buttonKlassen("geist", "klein")}>
            <Pencil aria-hidden />
            <span className="max-sm:sr-only">Bearbeiten</span>
          </DetailLink>
          {e.verliehen && <span className="text-sm text-gedaempft">Umlagern und Ausbuchen geht nach der Rückgabe.</span>}
        </div>
      )}
    </li>
  );
}

/** Öffnet Fotos und Dokumente des Exemplars im Detailfeld. */
function AnhangHinweis({ e }: { e: ExemplarDetail }) {
  return (
    <DetailLink id={e.id} className="-my-2 inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-akzent underline-offset-4 hover:underline lg:pointer-fine:min-h-9">
      <Paperclip className="size-4" aria-hidden />
      {zeigeAnzahl(e.anhaenge.length)}
    </DetailLink>
  );
}

/** Ausgebuchtes Exemplar mit „Zurückholen“ */
export function AusgebuchtZeile({ e, einheit, schreiben }: { e: ExemplarDetail; einheit: EinheitName; schreiben: boolean }) {
  const [laeuft, starte] = useTransition();
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 sm:px-5">
      <span className="min-w-0 flex-[1_1_12rem] text-sm">
        <span className="font-medium">{zeigeMenge(e.menge, einheit)}</span>
        <span className="text-gedaempft"> · ausgebucht am {zeigeTag(e.ausgebuchtAm!)}</span>
        {e.ort.schluessel && <OrtPfad ort={e.ort} />}
        {e.anhaenge.length > 0 && (
          <span className="flex pt-2">
            <AnhangHinweis e={e} />
          </span>
        )}
      </span>
      {schreiben && (
        <Button
          variante="geist"
          groesse="klein"
          className="-mr-2"
          disabled={laeuft}
          onClick={() =>
            starte(async () => {
              const ergebnis = await zurueckholen(e.id, e.version);
              if (ergebnis.status === "fehler") zeigeFehler(ergebnis.meldung);
              else zeigeRueckmeldung("Zurückgeholt");
            })
          }
        >
          <Undo2 aria-hidden />
          Zurückholen
        </Button>
      )}
    </li>
  );
}
