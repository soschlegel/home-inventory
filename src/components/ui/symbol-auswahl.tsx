import { SYMBOLE } from "@/lib/symbole";
import { Symbol } from "./symbol";

/**
 * Wahl eines Symbols aus der festen Liste: Radioknöpfe als Kacheln (Pfeiltasten wandern, ein Tabulator-Schritt). Der erste
 * Eintrag „Ohne“ schickt einen leeren Wert.
 */
export function SymbolAuswahl({ name, defaultValue = "" }: { name: string; defaultValue?: string }) {
  return (
    <div className="grid max-h-60 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1 overflow-y-auto rounded-lg border border-feldrand p-1.5">
      {[{ name: "", titel: "Ohne Symbol" }, ...SYMBOLE].map((s) => (
        <label
          key={s.name}
          title={s.titel}
          className="relative flex h-11 cursor-pointer items-center justify-center rounded-md text-gedaempft hover:bg-flaeche-2 hover:text-text has-checked:bg-akzent has-checked:text-akzent-text has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-akzent"
        >
          <input type="radio" name={name} value={s.name} defaultChecked={s.name === defaultValue} aria-label={s.titel} className="absolute inset-0 cursor-pointer appearance-none outline-none" />
          {s.name ? <Symbol name={s.name} className="size-5" /> : <span className="text-xs">Ohne</span>}
        </label>
      ))}
    </div>
  );
}
