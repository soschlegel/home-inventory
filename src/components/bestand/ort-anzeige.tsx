import { CircleHelp, UserRound } from "lucide-react";
import Link from "next/link";
import { farbKlassen } from "@/components/ui/farbe";
import { Symbol } from "@/components/ui/symbol";
import { cn } from "@/lib/cn";
import { ortAdresse, type OrtAnzeige } from "@/lib/ort";

/** Farbige Kachel mit dem Symbol eines Orts, einer Person oder „kein Ort“. */
export function OrtKachel({ ort, gross }: { ort: Pick<OrtAnzeige, "schluessel" | "symbol" | "farbe">; gross?: boolean }) {
  const raum = ort.schluessel.startsWith("raum:");
  const klasse = gross ? "size-6" : "size-[1.125rem]";
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg",
        gross ? "size-12" : "size-9",
        raum ? "bg-akzent-weich text-akzent-weich-text" : farbKlassen(ort.farbe),
      )}
    >
      {ort.schluessel === "" ? <CircleHelp className={klasse} /> : ort.schluessel.startsWith("person:") ? <UserRound className={klasse} /> : <Symbol name={ort.symbol} className={klasse} />}
    </span>
  );
}

/**
 * Ortspfad, ungekürzt: Wo etwas liegt, ist die wichtigste Angabe der App. Reicht die Zeile nicht, bricht er zwischen zwei Orten
 * um. Mit `link` führt er zur Seite des Orts.
 */
export function OrtPfad({ ort, link, className }: { ort: OrtAnzeige; link?: boolean; className?: string }) {
  const inhalt = ort.pfad.map((name, i) => {
    const letzter = i === ort.pfad.length - 1;
    return (
      <span key={i} className={cn("inline-block max-w-full", letzter && ort.schluessel && "font-medium text-text")}>
        {name}
        {!letzter && <span className="whitespace-pre">{"\u00a0› "}</span>}
      </span>
    );
  });
  const klassen = cn("min-w-0 max-w-full break-words text-gedaempft", ort.schluessel === "" && "italic", className);
  return link && ort.schluessel ? (
    <Link href={ortAdresse(ort.schluessel)} className={cn(klassen, "underline-offset-4 hover:underline max-lg:flex max-lg:min-h-11 max-lg:flex-wrap max-lg:content-center")}>
      {inhalt}
    </Link>
  ) : (
    <span className={klassen}>{inhalt}</span>
  );
}
