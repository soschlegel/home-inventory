import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { FARBEN } from "@/lib/farben";
import { farbKlassen } from "./farbe";

/** Wahl einer Farbe aus der festen Palette: Radioknöpfe als Farbflächen, die gewählte trägt einen Haken. */
export function FarbAuswahl({ name, defaultValue = "grau" }: { name: string; defaultValue?: string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {FARBEN.map((f) => (
        <label
          key={f.name}
          title={f.titel}
          className={cn(
            "group relative flex size-11 cursor-pointer items-center justify-center rounded-lg ring-current ring-inset has-checked:ring-2",
            "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-akzent",
            farbKlassen(f.name),
          )}
        >
          <input type="radio" name={name} value={f.name} defaultChecked={f.name === defaultValue} aria-label={f.titel} className="absolute inset-0 cursor-pointer appearance-none outline-none" />
          <span aria-hidden className="size-4 rounded-full bg-current group-has-checked:hidden" />
          <Check aria-hidden className="hidden size-5 group-has-checked:block" strokeWidth={3} />
        </label>
      ))}
    </div>
  );
}
