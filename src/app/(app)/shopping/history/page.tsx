import { ShoppingCart } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Seitenwahl } from "@/components/bestand/seitenwahl";
import { EinkaufEintraege } from "@/components/einkauf/einkaeufe";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";
import { listeEinkaeufe } from "@/server/dienste/einkaeufe";

export const metadata: Metadata = { title: "Letzte Einkäufe" };

export default async function VerlaufSeite({ searchParams }: PageProps<"/shopping/history">) {
  const akteur = await akteurFuerSeite();
  const { gesamt, seite, jeSeite, eintraege } = await listeEinkaeufe(akteur, (await searchParams).page);
  return (
    <>
      <Seitenkopf vorzeile={<Brotkrumen pfad={[{ text: "Einkaufen", href: "/shopping" }, { text: "Letzte Einkäufe" }]} />} titel="Letzte Einkäufe" />
      {gesamt === 0 ? (
        <LeererZustand
          icon={ShoppingCart}
          titel="Noch kein Einkauf eingebucht"
          text="Nach dem Einkauf bringt „Einkauf einbuchen“ das Abgehakte in den Bestand. Hier steht dann, was wann wo gekauft wurde."
          aktion={
            <Link href="/shopping" className={buttonKlassen("sekundaer")}>
              Zur Einkaufsliste
            </Link>
          }
        />
      ) : (
        <>
          <Karte className="tabellenbreite overflow-hidden">
            <EinkaufEintraege einkaeufe={eintraege} />
          </Karte>
          <Seitenwahl gesamt={gesamt} seite={seite} jeSeite={jeSeite} adresse={(s) => `/shopping/history${s > 1 ? `?page=${s}` : ""}`} />
        </>
      )}
    </>
  );
}
