import Link from "next/link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { zeigeTag } from "@/lib/datum";
import { zeigeMenge } from "@/lib/menge";
import type { EinkaufKurz } from "@/server/dienste/einkaeufe";

/** Eingebuchte Einkäufe mit Geschäft, Datum und Waren. */
export function EinkaufEintraege({ einkaeufe }: { einkaeufe: EinkaufKurz[] }) {
  return (
    <ul className="divide-y divide-rand">
      {einkaeufe.map((e) => (
        <li key={e.id}>
          <Link href={`/shopping/${encodeURIComponent(e.id)}`} className="block px-4 py-3 hover:bg-flaeche-2 sm:px-5">
            <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="font-medium">{e.geschaeft?.name ?? "Einkauf"}</span>
              {e.zurueckgenommen && <Abzeichen>Zurückgenommen</Abzeichen>}
              <span className="text-sm text-gedaempft tabular-nums">{zeigeTag(e.datum)}</span>
            </span>
            <span className="mt-0.5 line-clamp-3 text-sm break-words text-gedaempft">
              {e.waren.map((w) => (w.menge ? `${zeigeMenge(w.menge, w.einheit)} ${w.text}` : w.text)).join(", ")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
