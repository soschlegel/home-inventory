import { istFarbName, type FarbName } from "@/lib/farben";

// Ausgeschrieben, damit Tailwind die Klassen findet.
const KLASSEN: Record<FarbName, string> = {
  grau: "bg-farbe-grau-weich text-farbe-grau",
  rot: "bg-farbe-rot-weich text-farbe-rot",
  orange: "bg-farbe-orange-weich text-farbe-orange",
  gelb: "bg-farbe-gelb-weich text-farbe-gelb",
  gruen: "bg-farbe-gruen-weich text-farbe-gruen",
  tuerkis: "bg-farbe-tuerkis-weich text-farbe-tuerkis",
  blau: "bg-farbe-blau-weich text-farbe-blau",
  violett: "bg-farbe-violett-weich text-farbe-violett",
  rosa: "bg-farbe-rosa-weich text-farbe-rosa",
  braun: "bg-farbe-braun-weich text-farbe-braun",
};

/** Fläche und Schrift zu einem gespeicherten Farbnamen; unbekannte und fehlende Namen sind grau. */
export function farbKlassen(name: string | null): string {
  return KLASSEN[istFarbName(name) ? name : "grau"];
}
