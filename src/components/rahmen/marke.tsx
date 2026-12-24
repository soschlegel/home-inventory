import { Package } from "lucide-react";

/** Zeichen der App. */
export function MarkenZeichen({ gross = false }: { gross?: boolean }) {
  return (
    <span className={`flex shrink-0 items-center justify-center bg-akzent text-akzent-text shadow-karte ${gross ? "size-14 rounded-2xl" : "size-8 rounded-lg"}`}>
      <Package className={gross ? "size-7" : "size-[1.125rem]"} aria-hidden />
    </span>
  );
}
