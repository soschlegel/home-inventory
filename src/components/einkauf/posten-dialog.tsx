"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { aufListeSetzen, geschaefteSetzen, vonListeNehmen } from "@/app/(app)/shopping/aktionen";
import { GeschaefteWahl } from "@/components/bestand/gruppen-wahl";
import { MengenFeld } from "@/components/bestand/mengen-feld";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button, buttonKlassen } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";
import { neuerHaken, type GeschaeftName, type Haken, type ListenEintrag } from "@/lib/einkauf";
import { gleicheAb, verwirfUngesendet } from "@/lib/einkauf-warteschlange";
import { einheitZu, leseMenge, mengeFuerEingabe, vergleiche, zeigeMenge } from "@/lib/menge";

export const OHNE_NETZ = "Das braucht eine Verbindung. Abhaken und freie Einträge gehen auch ohne.";

/** Menge, Sorte und Geschäft eines Eintrags; „Übernehmen“ hakt mit dieser Menge ab und geht auch ohne Netz. */
export function PostenDialog({ eintrag: e, geschaeftId, geschaefte, onHaken, onSchliessen }: {
  eintrag: ListenEintrag;
  geschaeftId: string | null;
  geschaefte: GeschaeftName[];
  onHaken: (haken: Haken) => void;
  onSchliessen: () => void;
}) {
  const vorgabe = e.haken ?? neuerHaken(e, geschaeftId);
  const [menge, setMenge] = useState(vorgabe.menge ? mengeFuerEingabe(vorgabe.menge) : "1");
  const [sorteId, setSorteId] = useState(vorgabe.sorteId ?? "");
  const sorte = e.sorten.find((s) => s.id === sorteId);
  const [bei, setBei] = useState<string[]>();
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  const gelesen = leseMenge(menge);
  const gueltig = gelesen !== null && vergleiche(gelesen, "0") > 0;
  // Bei Waren gehört das Geschäft zum Gegenstand, sonst nur zu diesem Eintrag.
  const einzeln = !sorte;
  const gewaehlt = bei ?? (sorte ? sorte.geschaefte : e.geschaeftId ? [e.geschaeftId] : []);

  function online(aktion: () => Promise<AktionsErgebnis>, danach?: () => void) {
    starte(async () => {
      const ergebnis = await aktion().catch((): AktionsErgebnis => ({ status: "fehler", meldung: OHNE_NETZ }));
      if (ergebnis.status === "fehler") {
        setFehler(ergebnis.meldung);
        return;
      }
      setFehler(null);
      void gleicheAb();
      danach?.();
    });
  }

  return (
    <Dialog
      offen
      onSchliessen={onSchliessen}
      titel={e.name}
      beschreibung={e.bedarf ? `${zeigeMenge(e.bedarf.bestand, null)} von mindestens ${zeigeMenge(e.bedarf.mindestbestand, e.einheit)} da` : undefined}
      nurAuswahl
      unten
      aktionen={
        <>
          {!e.haken && e.art !== "frei" && (
            <Button variante="sekundaer" disabled={!gueltig || laeuft} onClick={() => online(() => aufListeSetzen(e.schluessel, { menge: gelesen, geschaeftId: e.geschaeftId }), onSchliessen)}>
              Nur Menge merken
            </Button>
          )}
          <Button
            disabled={!gueltig}
            onClick={() => {
              onHaken({ sorteId: sorteId || null, menge: gelesen, geschaeftId: e.haken ? e.haken.geschaeftId : geschaeftId });
              onSchliessen();
            }}
          >
            {e.haken ? "Übernehmen" : "Abhaken"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {fehler && <Meldung>{fehler}</Meldung>}
        <div className="flex flex-col gap-1.5">
          <span className="font-medium">Menge</span>
          <div className="flex flex-wrap items-center gap-3">
            <MengenFeld aria-label="Menge" wert={menge} onWert={setMenge} min="1" />
            {(sorte ?? e).einheit && <span className="text-gedaempft">{einheitZu(gelesen ?? "0", (sorte ?? e).einheit!)}</span>}
          </div>
        </div>
        {e.art === "gruppe" && e.sorten.length > 0 && (
          <label className="flex flex-col gap-1.5">
            <span className="font-medium">Sorte</span>
            <Auswahl
              value={sorteId}
              onChange={(x) => {
                setSorteId(x.target.value);
                setBei(undefined);
              }}
              optionen={e.sorten.map((s) => ({ wert: s.id, text: s.name }))}
            />
          </label>
        )}
        <div className="flex flex-col gap-1.5">
          <span className="font-medium">{einzeln ? "Kaufen bei" : e.art === "gruppe" ? `„${sorte.name}“ gibt es bei` : "Gibt es bei"}</span>
          {einzeln ? (
            <Auswahl
              aria-label="Kaufen bei"
              leer="Egal wo"
              value={gewaehlt[0] ?? ""}
              disabled={laeuft}
              onChange={(x) => {
                const neu = x.target.value;
                setBei(neu ? [neu] : []);
                online(() => aufListeSetzen(e.schluessel, { menge: e.vonHand ? e.soll : null, geschaeftId: neu || null }));
              }}
              optionen={geschaefte.map((g) => ({ wert: g.id, text: g.name }))}
            />
          ) : (
            <GeschaefteWahl
              optionen={geschaefte.map((g) => ({ wert: g.id, text: g.name }))}
              werte={gewaehlt}
              onWerte={setBei}
              onSchliessen={() => bei && online(() => geschaefteSetzen(sorte.id, bei))}
            />
          )}
        </div>
        <div className="-mx-3 flex flex-wrap gap-x-2">
          {sorte && (
            <Link href={`/items/${encodeURIComponent(sorte.id)}`} className={buttonKlassen("geist")}>
              Zum Gegenstand
            </Link>
          )}
          {e.vonHand && (
            <Button
              variante="geist"
              disabled={laeuft}
              onClick={() => {
                if (e.art === "frei" && verwirfUngesendet(e.id)) onSchliessen();
                else online(() => vonListeNehmen(e.schluessel), onSchliessen);
              }}
            >
              {e.bedarf ? "Eigene Angaben entfernen" : "Von der Liste nehmen"}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
