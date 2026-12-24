import type { SymbolName } from "./symbole";

/** Übliche Räume zum Antippen beim Anlegen, mit passendem Symbol. */
export const RAUM_VORSCHLAEGE: { name: string; symbol: SymbolName }[] = [
  { name: "Küche", symbol: "cooking-pot" },
  { name: "Wohnzimmer", symbol: "sofa" },
  { name: "Schlafzimmer", symbol: "bed-double" },
  { name: "Kinderzimmer", symbol: "baby" },
  { name: "Arbeitszimmer", symbol: "lamp-desk" },
  { name: "Bad", symbol: "bath" },
  { name: "Flur", symbol: "door-open" },
  { name: "Keller", symbol: "warehouse" },
  { name: "Waschküche", symbol: "washing-machine" },
  { name: "Dachboden", symbol: "tent" },
  { name: "Garage", symbol: "car" },
  { name: "Garten", symbol: "trees" },
];

/** Weitere Wortteile, die auf ein Symbol schließen lassen; der erste passende zählt. */
const WORTTEILE: [string, SymbolName][] = [
  ["küche", "cooking-pot"], ["ess", "utensils"], ["wohn", "sofa"], ["schlaf", "bed-double"], ["gäste", "bed-double"], ["kind", "baby"],
  ["arbeit", "lamp-desk"], ["büro", "lamp-desk"], ["wc", "toilet"], ["toilette", "toilet"], ["bad", "bath"], ["wasch", "washing-machine"],
  ["dach", "tent"], ["speicher", "tent"], ["garage", "car"], ["carport", "car"], ["garten", "trees"], ["terrasse", "trees"], ["balkon", "trees"],
  ["keller", "warehouse"], ["lager", "warehouse"], ["abstell", "warehouse"], ["vorrat", "apple"], ["speise", "apple"], ["hobby", "hammer"], ["werkstatt", "hammer"],
];

/** Passendes Symbol zu einem Raumnamen, z. B. „Gästebad“ → Badewanne; „“, wenn keins naheliegt. */
export function symbolZuRaum(name: string): SymbolName | "" {
  const klein = name.toLowerCase();
  const vorschlag = RAUM_VORSCHLAEGE.find((v) => v.name.toLowerCase() === klein);
  // „Gästebad“ ist ein Bad: der Wortteil am Ende geht vor.
  return vorschlag?.symbol ?? (WORTTEILE.find(([teil]) => klein.endsWith(teil)) ?? WORTTEILE.find(([teil]) => klein.includes(teil)))?.[1] ?? "";
}
