import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface DatenEintrag {
  titel: string;
  wert: ReactNode;
  /** über die ganze Breite, z. B. Notiz */
  breit?: boolean;
}

/** Beschriftete Werte nebeneinander, so viele, wie hineinpassen. Leere Werte erscheinen als „–“. */
export function Datenliste({ eintraege, className }: { eintraege: DatenEintrag[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.5rem),1fr))] gap-x-6 gap-y-4 text-sm", className)}>
      {eintraege.map(({ titel, wert, breit }) => (
        <div key={titel} className={cn("min-w-0", breit && "col-span-full")}>
          <dt className="text-xs font-medium text-gedaempft">{titel}</dt>
          <dd className="lesebreite mt-0.5 break-words whitespace-pre-line">
            {wert === null || wert === undefined || wert === "" ? <span className="text-gedaempft">–</span> : wert}
          </dd>
        </div>
      ))}
    </dl>
  );
}
