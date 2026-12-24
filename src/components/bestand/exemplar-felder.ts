import type { FeldDefinition } from "@/components/formular/typen";
import { ZUSTAND_OPTIONEN } from "@/lib/zustand";

/** Angaben eines Exemplars außer Menge, Ort und Notiz; dieselben beim Erfassen und beim Bearbeiten. */
export const EXEMPLAR_FELDER: FeldDefinition[] = [
  { name: "ablaufAm", beschriftung: "Haltbar bis", typ: "datum" },
  { name: "zustand", beschriftung: "Zustand", typ: "auswahl", leer: "Keine Angabe", optionen: ZUSTAND_OPTIONEN },
  { name: "seriennummer", beschriftung: "Seriennummer" },
  { name: "garantieBis", beschriftung: "Garantie bis", typ: "datum" },
  { name: "kaufdatum", beschriftung: "Gekauft am", typ: "datum" },
  { name: "kaufpreisCent", beschriftung: "Kaufpreis in Euro", typ: "euro" },
  { name: "kauflink", beschriftung: "Kauflink", platzhalter: "https://…", breit: true },
];
