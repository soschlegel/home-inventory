import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Karte({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border border-rand bg-flaeche shadow-karte", className)} {...rest} />;
}

/** Kopf einer Karte. Passen Titel und Knöpfe nicht nebeneinander, rutschen die Knöpfe darunter. */
export function KarteKopf({ titel, beschreibung, aktionen }: { titel: ReactNode; beschreibung?: ReactNode; aktionen?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-5">
      <div className="min-w-0 flex-[1_1_8rem]">
        <h2 className="text-base font-semibold tracking-tight">{titel}</h2>
        {beschreibung && <p className="lesebreite mt-1 text-sm text-gedaempft">{beschreibung}</p>}
      </div>
      {aktionen && <div className="flex shrink-0 items-center gap-2">{aktionen}</div>}
    </div>
  );
}

export function KarteInhalt({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-5", className)} {...rest} />;
}
