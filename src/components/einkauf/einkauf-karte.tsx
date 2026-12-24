"use client";

import { ListPlus, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { aufListeSetzen, geschaefteSetzen } from "@/app/(app)/shopping/aktionen";
import { GeschaefteWahl } from "@/components/bestand/gruppen-wahl";
import { Button, buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { zeigeFehler, zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import type { GeschaeftName } from "@/lib/einkauf";

const KEIN_NETZ = "Das hat nicht geklappt. Bitte erneut versuchen.";

/** „Gibt es bei“ und „Auf die Einkaufsliste“ an der Seite eines Gegenstands. */
export function EinkaufKarte({ id, bei, geschaefte, aufListe, noetig, schreiben }: { id: string; bei: GeschaeftName[]; geschaefte: GeschaeftName[]; aufListe: boolean; noetig: boolean; schreiben: boolean }) {
  const ids = bei.map((g) => g.id);
  const [werte, setWerte] = useState<string[] | null>(null);
  const [laeuft, starte] = useTransition();
  if (!schreiben && bei.length === 0 && !aufListe && !noetig) return null;

  function speichere() {
    if (!werte || (werte.length === ids.length && werte.every((w) => ids.includes(w)))) return;
    starte(async () => {
      const ergebnis = await geschaefteSetzen(id, werte).catch(() => null);
      if (ergebnis?.status === "ok") zeigeRueckmeldung("Gespeichert");
      else zeigeFehler(ergebnis?.status === "fehler" ? ergebnis.meldung : KEIN_NETZ);
      setWerte(null);
    });
  }
  return (
    <Karte>
      <KarteKopf titel="Einkaufen" />
      <KarteInhalt className="flex flex-col gap-4 pt-4">
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="text-gedaempft">Gibt es bei</span>
          {schreiben ? (
            <GeschaefteWahl optionen={geschaefte.map((g) => ({ wert: g.id, text: g.name }))} werte={werte ?? ids} onWerte={setWerte} onSchliessen={speichere} disabled={laeuft} />
          ) : (
            <span className="font-medium">{bei.map((g) => g.name).join(", ") || "Noch kein Geschäft"}</span>
          )}
        </div>
        {aufListe || noetig ? (
          <Link href="/shopping" className={`${buttonKlassen("sekundaer")} self-start`}>
            <ShoppingCart aria-hidden />
            Steht auf der Einkaufsliste
          </Link>
        ) : (
          schreiben && (
            <Button
              variante="sekundaer"
              className="self-start"
              disabled={laeuft}
              onClick={() =>
                starte(async () => {
                  const ergebnis = await aufListeSetzen(`gegenstand:${id}`).catch(() => null);
                  if (ergebnis?.status === "ok") zeigeRueckmeldung("Steht auf der Einkaufsliste");
                  else zeigeFehler(ergebnis?.status === "fehler" ? ergebnis.meldung : KEIN_NETZ);
                })
              }
            >
              <ListPlus aria-hidden />
              Auf die Einkaufsliste
            </Button>
          )
        )}
      </KarteInhalt>
    </Karte>
  );
}
