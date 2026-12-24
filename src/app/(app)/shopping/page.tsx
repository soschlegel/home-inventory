import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { EinkaufEintraege } from "@/components/einkauf/einkaeufe";
import { Einkaufsliste } from "@/components/einkauf/einkaufsliste";
import { Karte } from "@/components/ui/karte";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { listeEinkaeufe } from "@/server/dienste/einkaeufe";
import { ladeEinkaufsliste } from "@/server/dienste/einkaufsliste";

export const metadata: Metadata = { title: "Einkaufen" };

const LETZTE = 3;

export default async function EinkaufenSeite() {
  const akteur = await akteurFuerSeite();
  const [liste, letzte] = await Promise.all([ladeEinkaufsliste(akteur), listeEinkaeufe(akteur, 1, LETZTE)]);
  return (
    <>
      <h1 className="mb-4 text-2xl font-semibold tracking-tight lg:mb-6">Einkaufen</h1>
      <Einkaufsliste anfang={liste} anfangsGeschaeft={(await cookies()).get("einkauf-geschaeft")?.value || null} darfSchreiben={darfSchreiben(akteur)}>
        {letzte.gesamt > 0 && (
          <Karte>
            <h2>
              <Link href="/shopping/history" className="flex min-h-13 items-center gap-2.5 rounded-t-xl px-4 font-semibold tracking-tight hover:bg-flaeche-2 sm:px-5">
                <span className="flex-1">Letzte Einkäufe</span>
                <span className="text-sm font-normal text-gedaempft tabular-nums">Alle {letzte.gesamt}</span>
                <ArrowRight className="size-4 text-gedaempft" aria-hidden />
              </Link>
            </h2>
            <div className="border-t border-rand">
              <EinkaufEintraege einkaeufe={letzte.eintraege} />
            </div>
          </Karte>
        )}
      </Einkaufsliste>
    </>
  );
}
