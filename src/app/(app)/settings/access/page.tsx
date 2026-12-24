import { UserCheck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { zeigeZeitpunkt } from "@/lib/datum";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten, ROLLEN, ROLLEN_BEZEICHNUNG } from "@/server/access/regeln";
import { listeZugaenge, type Zugang } from "@/server/dienste/zugang";
import { adresseFreigeben, rolleAendern, zugangEntziehen } from "./aktionen";

export const metadata: Metadata = { title: "Zugang" };

const ROLLE: FeldDefinition = {
  name: "rolle",
  beschriftung: "Rolle",
  typ: "auswahl",
  breit: true,
  optionen: ROLLEN.map((wert) => ({ wert, text: ROLLEN_BEZEICHNUNG[wert] })),
  hinweis: "Betrachter sehen alles. Bearbeiter erfassen und ändern. Administratoren löschen außerdem endgültig und verwalten den Zugang.",
};

export default async function ZugangSeite() {
  const akteur = await akteurFuerSeite();
  if (!darfVerwalten(akteur)) notFound();
  const zugaenge = await listeZugaenge(akteur);
  const freigeben = (
    <FormularDialog
      knopf="Adresse freigeben"
      icon="plus"
      titel="Adresse freigeben"
      aktion={adresseFreigeben}
      felder={[{ name: "email", beschriftung: "E-Mail-Adresse", typ: "email", pflicht: true, breit: true, hinweis: "Die Adresse des Kontos, mit dem sich die Person anmeldet." }, ROLLE]}
      werte={{ rolle: "EDITOR" }}
      absenden="Freigeben"
      rueckmeldung="Freigegeben"
    />
  );
  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Einstellungen", href: "/settings" }, { text: "Zugang" }]} />}
        titel="Zugang"
        beschreibung="Nur diese Adressen kommen hinein. Die App verschickt keine Einladung: Nach dem Freigeben genügt es, sich anzumelden."
        aktionen={zugaenge.length > 0 && freigeben}
      />
      {zugaenge.length === 0 ? (
        <LeererZustand icon={UserCheck} titel="Noch keine Adresse freigegeben" text="Bis dahin kann sich niemand über einen Anbieter anmelden." aktion={freigeben} />
      ) : (
        <>
          <Karte>
            <ul className="divide-y divide-rand">
              {zugaenge.map((z) => (
                <Eintrag key={z.email} zugang={z} />
              ))}
            </ul>
          </Karte>
          {zugaenge.some((z) => !z.freigabe) && (
            <p className="lesebreite mt-3 px-1 text-sm text-gedaempft">„Fest eingetragen“ heißt: Die Adresse steht auf dem Server in ADMIN_EMAILS und lässt sich nur dort ändern.</p>
          )}
        </>
      )}
    </>
  );
}

function Eintrag({ zugang: z }: { zugang: Zugang }) {
  const wer = z.name ?? z.email;
  const versteckt = z.freigabe && { id: z.freigabe.id, baseVersion: String(z.freigabe.version) };
  return (
    <li className="flex items-center gap-3 py-3 pr-3 pl-5">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium break-all">{wer}</span>
          <Abzeichen ton={z.rolle === "ADMIN" ? "akzent" : "neutral"}>{ROLLEN_BEZEICHNUNG[z.rolle]}</Abzeichen>
          {!z.freigabe && <Abzeichen>Fest eingetragen</Abzeichen>}
          {z.istSelbst && <Abzeichen>Eigener Zugang</Abzeichen>}
        </p>
        {z.name && <p className="mt-0.5 text-sm break-all text-gedaempft">{z.email}</p>}
        <p className="mt-0.5 text-sm text-gedaempft">{z.letzteAnmeldungAm ? `Zuletzt angemeldet am ${zeigeZeitpunkt(z.letzteAnmeldungAm)}` : "Noch nie angemeldet"}</p>
      </div>
      {versteckt && !z.istSelbst && (
        <div className="flex shrink-0">
          <FormularDialog
            knopf={`Zugang für ${wer} entziehen`}
            icon="loeschen"
            nurIcon
            knopfVariante="geist"
            titel="Zugang entziehen?"
            aktion={zugangEntziehen}
            felder={[]}
            versteckt={versteckt}
            absenden="Entziehen"
            absendenVariante="gefahr"
            rueckmeldung="Zugang entzogen"
            vorspann={
              <p className="text-gedaempft">
                <span className="font-medium break-words text-text">{wer}</span> kommt nicht mehr hinein, auch nicht auf Geräten, die gerade angemeldet sind.
                {z.beiPerson > 0 && ` Was bei dieser Person liegt (${z.beiPerson === 1 ? "1 Eintrag" : `${z.beiPerson} Einträge`}), bleibt dort eingetragen.`}
              </p>
            }
          />
          <FormularDialog
            knopf={`Rolle von ${wer} ändern`}
            icon="stift"
            nurIcon
            knopfVariante="geist"
            titel="Rolle ändern"
            beschreibung={wer}
            aktion={rolleAendern}
            felder={[ROLLE]}
            werte={{ rolle: z.rolle }}
            versteckt={versteckt}
          />
        </div>
      )}
    </li>
  );
}
