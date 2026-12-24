import type { Metadata } from "next";
import Link from "next/link";
import { OrtPfad } from "@/components/bestand/ort-anzeige";
import { OrteAnbieter } from "@/components/bestand/orte-kontext";
import { EinkaufFormular } from "@/components/einkauf/einkauf-formular";
import { EinkaufZuruecknehmen } from "@/components/einkauf/zuruecknehmen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { zeigeTag } from "@/lib/datum";
import { zeigeMenge } from "@/lib/menge";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { ladeEinkauf, type EinkaufDetail } from "@/server/dienste/einkaeufe";
import { ladeFormularListen } from "@/server/dienste/gegenstaende";
import { ladeOrte } from "@/server/dienste/lagerorte";

export const metadata: Metadata = { title: "Einkauf" };

export default async function EinkaufSeite({ params }: PageProps<"/shopping/[id]">) {
  const akteur = await akteurFuerSeite();
  const { id } = await params;
  const [einkauf, listen, orte] = await Promise.all([oder404(ladeEinkauf(akteur, id)), ladeFormularListen(akteur), ladeOrte(akteur)]);
  const schreiben = darfSchreiben(akteur);
  const krumen = <Brotkrumen pfad={[{ text: "Einkaufen", href: "/shopping" }, { text: einkauf.stand === "ENTWURF" ? "Einbuchen" : zeigeTag(einkauf.datum) }]} />;
  if (einkauf.stand === "ENTWURF" && schreiben) {
    return (
      <OrteAnbieter daten={orte}>
        <Seitenkopf vorzeile={krumen} titel="Einkauf einbuchen" />
        <EinkaufFormular einkauf={einkauf} {...listen} />
      </OrteAnbieter>
    );
  }
  return (
    <>
      <Seitenkopf
        vorzeile={krumen}
        titel={einkauf.geschaeft ? `Einkauf bei ${einkauf.geschaeft.name}` : "Einkauf"}
        beschreibung={`${einkauf.stand === "ENTWURF" ? "Noch nicht eingebucht, " : ""}${zeigeTag(einkauf.datum)}`}
        aktionen={einkauf.stand === "GEBUCHT" && schreiben && <EinkaufZuruecknehmen id={einkauf.id} />}
      />
      {einkauf.stand === "ZURUECKGENOMMEN" && (
        <Meldung ton="hinweis" className="mb-4">
          Dieser Einkauf wurde zurückgenommen und zählt nicht im Bestand.
        </Meldung>
      )}
      <Waren zeilen={einkauf.zeilen} />
    </>
  );
}

function Waren({ zeilen }: { zeilen: EinkaufDetail["zeilen"] }) {
  return (
    <Karte>
      <ul className="divide-y divide-rand">
        {zeilen.map((z, i) => (
          <li key={i} className="relative flex min-h-14 items-center gap-4 px-4 py-2.5 sm:px-5">
            <span className="min-w-0 flex-1">
              {z.gegenstand ? (
                <Link href={`/items/${encodeURIComponent(z.gegenstand.id)}`} className="font-medium break-words underline-offset-4 after:absolute after:inset-0 hover:underline">
                  {z.gegenstand.name}
                </Link>
              ) : (
                <span className="font-medium break-words">{z.text}</span>
              )}
              <span className="block text-sm text-gedaempft">
                {z.menge ? <OrtPfad ort={z.ortAnzeige} /> : "Nur erledigt, nicht eingebucht"}
                {z.ablaufAm && ` · haltbar bis ${zeigeTag(z.ablaufAm)}`}
              </span>
            </span>
            {z.menge && <span className="shrink-0 font-medium tabular-nums">{zeigeMenge(z.menge, z.gegenstand?.einheit ?? null)}</span>}
          </li>
        ))}
      </ul>
    </Karte>
  );
}
