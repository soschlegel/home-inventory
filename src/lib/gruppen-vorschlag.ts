// Artikelgruppen aus dem Namen vorschlagen: „Milch A“ → „Milch“. Nur ein Vorschlag, gesetzt wird nie von selbst.

import { mitUmlautPaar, suchWoerter } from "./suchtext";

const HOECHSTENS = 3;
const KUERZESTE_ENDUNG = 4;

/** Wie gut ein Wort der Gruppe zu einem Wort des Namens passt: gleich, Einzahl/Mehrzahl, zweiter Wortteil („Vollmilch“); 0 = gar nicht */
function guete(gruppe: string, name: string): number {
  if (gruppe === name) return 3;
  const [kurz, lang] = gruppe.length < name.length ? [gruppe, name] : [name, gruppe];
  if (kurz.length >= KUERZESTE_ENDUNG && lang.startsWith(kurz) && lang.length - kurz.length <= 2) return 2;
  return gruppe.length >= KUERZESTE_ENDUNG && name.endsWith(gruppe) ? 1 : 0;
}

/** Gruppen, deren sämtliche Wörter im Namen vorkommen; die genauesten zuerst. */
export function schlageGruppenVor<T extends { name: string }>(name: string, gruppen: T[]): T[] {
  const woerter = suchWoerter(name).map(mitUmlautPaar);
  return gruppen
    .map((gruppe) => {
      const je = suchWoerter(gruppe.name).map((g) => Math.max(0, ...woerter.map((w) => guete(mitUmlautPaar(g), w))));
      return { gruppe, wert: je.length === 0 || je.includes(0) ? 0 : Math.min(...je) * 100 + je.length };
    })
    .filter((v) => v.wert > 0)
    .sort((a, b) => b.wert - a.wert)
    .slice(0, HOECHSTENS)
    .map((v) => v.gruppe);
}
