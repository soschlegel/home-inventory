"use client";

import { useRouter } from "next/navigation";
import { gegenstandAendern } from "@/app/(app)/items/aktionen";
import { DatenFormular, type DatenFormularProps } from "@/components/formular/daten-formular";
import { EingabeSchutz } from "@/components/formular/eingabe-schutz";
import { useEingabeSchutz } from "@/components/formular/schutz-kontext";
import { Karte } from "@/components/ui/karte";

type Props = Pick<DatenFormularProps, "felder" | "werte" | "versteckt"> & { adresse: string };

export function GegenstandBearbeiten(props: Props) {
  return (
    <EingabeSchutz>
      <Karte className="p-5">
        <Formular {...props} />
      </Karte>
    </EingabeSchutz>
  );
}

function Formular({ adresse, ...formular }: Props) {
  const router = useRouter();
  const schutz = useEingabeSchutz();
  const zurueck = () => router.replace(adresse);
  return <DatenFormular aktion={gegenstandAendern} {...formular} onErfolg={zurueck} onAbbrechen={() => (schutz ? schutz.frage(zurueck) : zurueck())} />;
}
