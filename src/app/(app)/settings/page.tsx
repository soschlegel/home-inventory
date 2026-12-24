import { ChevronRight, ListTree, type LucideIcon, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ThemaUmschalter } from "@/components/rahmen/thema-umschalter";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten, ROLLEN_BEZEICHNUNG } from "@/server/access/regeln";
import { VERSION } from "@/version";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function EinstellungenSeite() {
  const akteur = await akteurFuerSeite();
  const { nutzer } = akteur;
  return (
    <>
      <Seitenkopf titel="Einstellungen" />
      <div className="flex flex-col gap-6">
        <Karte>
          <Unterseite href="/settings/lists" icon={ListTree} titel="Listen" text="Geschäfte, Artikelgruppen, Lagerort-Arten und Einheiten" />
        </Karte>
        {darfVerwalten(akteur) && (
          <Karte>
            <Unterseite href="/settings/access" icon={UserCheck} titel="Zugang" text="Wer sich anmelden darf und mit welcher Rolle" />
          </Karte>
        )}
        <Karte className="pb-5">
          <KarteKopf titel="Darstellung" beschreibung="Gilt für diesen Browser." aktionen={<ThemaUmschalter />} />
        </Karte>
        <Karte>
          <KarteKopf titel="Konto" />
          <KarteInhalt>
            <Datenliste
              eintraege={[
                { titel: "Name", wert: nutzer.name },
                { titel: "E-Mail-Adresse", wert: nutzer.email },
                { titel: "Rolle", wert: ROLLEN_BEZEICHNUNG[nutzer.rolle] },
                { titel: "Version der App", wert: VERSION },
              ]}
            />
          </KarteInhalt>
        </Karte>
      </div>
    </>
  );
}

function Unterseite({ href, icon: Icon, titel, text }: { href: string; icon: LucideIcon; titel: string; text: string }) {
  return (
    <Link href={href} className="flex items-center gap-4 rounded-xl p-5 transition-colors hover:bg-flaeche-2">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-akzent-weich text-akzent-weich-text">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold tracking-tight">{titel}</span>
        <span className="block text-sm text-gedaempft">{text}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-gedaempft" aria-hidden />
    </Link>
  );
}
