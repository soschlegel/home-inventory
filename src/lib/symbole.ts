// Feste Liste der Symbole für Räume und Lagerort-Arten: Namen aus lucide-react, gespeichert in der Datenbank. Einträge nie
// umbenennen oder entfernen; neue bekommen zusätzlich ihr Bild in src/components/ui/symbol.tsx (der Typ erzwingt es).

export const SYMBOLE = [
  // Räume
  { name: "house", titel: "Haus" },
  { name: "sofa", titel: "Wohnzimmer" },
  { name: "armchair", titel: "Sessel" },
  { name: "bed-double", titel: "Schlafzimmer" },
  { name: "baby", titel: "Kinderzimmer" },
  { name: "cooking-pot", titel: "Küche" },
  { name: "utensils", titel: "Esszimmer" },
  { name: "bath", titel: "Bad" },
  { name: "toilet", titel: "WC" },
  { name: "lamp-desk", titel: "Arbeitszimmer" },
  { name: "washing-machine", titel: "Waschküche" },
  { name: "door-open", titel: "Flur" },
  { name: "warehouse", titel: "Lager" },
  { name: "car", titel: "Garage" },
  { name: "trees", titel: "Garten" },
  { name: "tent", titel: "Dachboden" },
  // Lagerorte
  { name: "wardrobe", titel: "Schrank" },
  { name: "shelving-unit", titel: "Regal" },
  { name: "rows-3", titel: "Fach" },
  { name: "inbox", titel: "Schublade" },
  { name: "package", titel: "Kiste" },
  { name: "box", titel: "Karton" },
  { name: "archive", titel: "Archivbox" },
  { name: "container", titel: "Container" },
  { name: "refrigerator", titel: "Kühlschrank" },
  { name: "snowflake", titel: "Gefrierfach" },
  { name: "luggage", titel: "Koffer" },
  { name: "shopping-basket", titel: "Korb" },
  { name: "toolbox", titel: "Werkzeugkasten" },
  { name: "folder", titel: "Ordner" },
  // Inhalt
  { name: "hammer", titel: "Werkzeug" },
  { name: "paintbrush", titel: "Farben" },
  { name: "lightbulb", titel: "Leuchtmittel" },
  { name: "cable", titel: "Kabel" },
  { name: "laptop", titel: "Technik" },
  { name: "book-open", titel: "Bücher" },
  { name: "shirt", titel: "Kleidung" },
  { name: "pill", titel: "Medikamente" },
  { name: "wine", titel: "Getränke" },
  { name: "apple", titel: "Vorräte" },
  { name: "sprout", titel: "Pflanzen" },
  { name: "bike", titel: "Fahrrad" },
  { name: "dumbbell", titel: "Sport" },
  { name: "gift", titel: "Geschenke" },
] as const;

export type SymbolName = (typeof SYMBOLE)[number]["name"];

export function istSymbolName(wert: unknown): wert is SymbolName {
  return SYMBOLE.some((s) => s.name === wert);
}
