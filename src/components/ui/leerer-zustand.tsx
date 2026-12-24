import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Leerer Zustand einer Seite oder Liste: sagt, was hier steht, und nennt mit `aktion` den nächsten Schritt. */
export function LeererZustand({ icon: Icon, titel, text, aktion }: { icon: LucideIcon; titel: string; text: ReactNode; aktion?: ReactNode }) {
  return (
    <div className="hinweisbreite rounded-xl border border-rand bg-flaeche px-6 py-10 shadow-karte sm:px-10 sm:py-12">
      <div className="mb-5 flex size-12 items-center justify-center rounded-xl bg-akzent-weich text-akzent-weich-text">
        <Icon className="size-6" aria-hidden />
      </div>
      <h2 className="text-lg font-semibold tracking-tight text-balance">{titel}</h2>
      <div className="mt-1.5 max-w-prose text-[15px] text-gedaempft">{text}</div>
      {aktion && <div className="mt-6 flex flex-wrap gap-2">{aktion}</div>}
    </div>
  );
}
