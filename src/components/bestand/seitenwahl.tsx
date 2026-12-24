import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonKlassen } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** „51–83 von 83“ mit Vor und Zurück; bei einer einzigen Seite nichts. `adresse` baut die Adresse einer Seite. */
export function Seitenwahl({ gesamt, seite, jeSeite, adresse }: { gesamt: number; seite: number; jeSeite: number; adresse: (seite: number) => string }) {
  if (gesamt <= jeSeite) return null;
  const letzte = Math.ceil(gesamt / jeSeite);
  const knopf = (ziel: number, text: string, Icon: typeof ChevronLeft) =>
    ziel >= 1 && ziel <= letzte ? (
      <Link href={adresse(ziel)} aria-label={text} title={text} className={buttonKlassen("sekundaer", "icon")}>
        <Icon aria-hidden />
      </Link>
    ) : (
      <span aria-hidden className={cn(buttonKlassen("sekundaer", "icon"), "opacity-40")}>
        <Icon />
      </span>
    );
  return (
    <nav aria-label="Seiten" className="tabellenbreite mt-4 flex items-center justify-between gap-4 text-sm text-gedaempft">
      <span className="tabular-nums">
        {(seite - 1) * jeSeite + 1}–{Math.min(seite * jeSeite, gesamt)} von {gesamt}
      </span>
      <span className="flex gap-2">
        {knopf(seite - 1, "Vorige Seite", ChevronLeft)}
        {knopf(seite + 1, "Nächste Seite", ChevronRight)}
      </span>
    </nav>
  );
}
