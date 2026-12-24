import type { Metadata } from "next";
import { GegenstandBearbeiten } from "@/components/bestand/gegenstand-bearbeiten";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { VORWARN_TAGE } from "@/lib/datum";
import { mengeFuerEingabe } from "@/lib/menge";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { ladeFormularListen, ladeGegenstand } from "@/server/dienste/gegenstaende";

export const metadata: Metadata = { title: "Gegenstand bearbeiten" };

export default async function BearbeitenSeite({ params }: PageProps<"/items/[id]/edit">) {
  const akteur = await akteurFuerSeite();
  const { id } = await params;
  const [g, { einheiten, gruppen, geschaefte }] = await Promise.all([oder404(ladeGegenstand(akteur, id)), ladeFormularListen(akteur)]);
  const adresse = `/items/${encodeURIComponent(id)}`;
  return (
    <>
      <Seitenkopf vorzeile={<Brotkrumen pfad={[{ text: "Gegenstände", href: "/items" }, { text: g.name, href: adresse }, { text: "Bearbeiten" }]} />} titel="Gegenstand bearbeiten" />
      {darfSchreiben(akteur) ? (
        <GegenstandBearbeiten
          adresse={adresse}
          versteckt={{ id, baseVersion: String(g.version) }}
          felder={[
            { name: "name", beschriftung: "Name", pflicht: true, breit: true },
            { name: "beschreibung", beschriftung: "Beschreibung", breit: true },
            { name: "einheitId", beschriftung: "Einheit", typ: "auswahl", pflicht: true, optionen: einheiten.map((e) => ({ wert: e.id, text: e.name })) },
            { name: "gruppeId", beschriftung: "Artikelgruppe", typ: "gruppe", hinweis: "Sorten, die sich gegenseitig ersetzen; ihr Bestand zählt zusammen.", optionen: gruppen.map((x) => ({ wert: x.id, text: x.name })) },
            { name: "mindestbestand", beschriftung: "Mindestbestand", typ: "zahl", hinweis: "Darunter erscheint es auf der Einkaufsliste." },
            { name: "geschaeftIds", beschriftung: "Gibt es bei", typ: "geschaefte", optionen: geschaefte.map((x) => ({ wert: x.id, text: x.name })) },
            { name: "ablaufVorwarnTage", beschriftung: "Vor Ablauf warnen (Tage)", typ: "zahl", platzhalter: String(VORWARN_TAGE) },
            { name: "barcode", beschriftung: "Barcode" },
            { name: "link", beschriftung: "Link", platzhalter: "https://…" },
            { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
          ]}
          werte={{
            name: g.name,
            beschreibung: g.beschreibung ?? "",
            einheitId: g.einheit.id,
            gruppeId: g.gruppe?.id ?? "",
            mindestbestand: g.mindestbestand ? mengeFuerEingabe(g.mindestbestand) : "",
            geschaeftIds: g.geschaefte.map((x) => x.id).join(","),
            ablaufVorwarnTage: g.ablaufVorwarnTage === null ? "" : String(g.ablaufVorwarnTage),
            barcode: g.barcode ?? "",
            link: g.link ?? "",
            notiz: g.notiz ?? "",
          }}
        />
      ) : (
        <Meldung ton="hinweis">Ändern ist ab der Rolle Bearbeiter möglich.</Meldung>
      )}
    </>
  );
}
