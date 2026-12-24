import { Package } from "lucide-react";
import { vorschauAdresse, type VorschauKante } from "@/lib/anhang";
import { cn } from "@/lib/cn";

/** Ein Foto aus dem Vorschau-Speicher; die Größe bestimmt der Rahmen. */
export function Foto({ id, alt, kante, gross, className }: { id: string; alt: string; kante: VorschauKante; gross?: string; className?: string }) {
  return (
    // Nicht über next/image: Dessen Zwischenspeicher liefert Bilder ohne Prüfung der Sitzung aus.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={vorschauAdresse(id, kante)}
      srcSet={gross && `${vorschauAdresse(id, 480)} 480w, ${vorschauAdresse(id, 1280)} 1280w`}
      sizes={gross}
      alt={alt}
      loading={gross ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      className={className}
    />
  );
}

/**
 * Kleines Bild vor dem Namen in Listen. Ohne Foto steht ein ruhiger Platzhalter gleicher Größe da, damit die Namen untereinander
 * stehen. Listen ganz ohne Fotos lassen die Spalte weg (`mitBildern`): Lauter gleiche Platzhalter kosten Platz und sagen nichts.
 */
export function Vorschaubild({ id, className }: { id: string | null; className?: string }) {
  return (
    <span aria-hidden className={cn("flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-flaeche-2", className)}>
      {id ? <Foto id={id} alt="" kante={160} className="size-full object-cover" /> : <Package className="size-[1.125rem] text-rand-stark" />}
    </span>
  );
}

export const mitBildern = (eintraege: { bild: string | null }[]) => eintraege.some((e) => e.bild !== null);
