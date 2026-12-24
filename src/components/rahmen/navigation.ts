// Navigation der App an einer Stelle: Seitenleiste (ab 1024 px), untere Leiste und Menü (Handy) lesen diese Liste. Ein Eintrag
// kommt erst dazu, wenn es seine Seite gibt; der Test seiten.test.ts prüft beide Richtungen.

import { House, type LucideIcon, MapPinned, Package, Plus, Search, Settings, ShoppingCart } from "lucide-react";

export interface NavPunkt {
  titel: string;
  href: string;
  icon: LucideIcon;
  /** Weitere Adressen, die zu diesem Punkt gehören (je mit ihren Unterseiten) */
  auch?: string[];
  /** Platz in der unteren Leiste am Handy, dort bei Bedarf mit eigenem Namen und Symbol; ohne steht der Punkt im Menü. */
  unten?: { titel?: string; icon?: LucideIcon; platz: number };
  /** Hervorgehobener Knopf oben in der Seitenleiste */
  knopf?: true;
  /** Nur zeigen, wenn die Person schreiben darf */
  nurSchreiben?: true;
}

export const NAVIGATION: NavPunkt[] = [
  { titel: "Neu erfassen", href: "/new", icon: Plus, knopf: true, nurSchreiben: true, unten: { titel: "Neu", platz: 3 } },
  { titel: "Start", href: "/", icon: House, unten: { titel: "Suchen", icon: Search, platz: 1 } },
  { titel: "Orte", href: "/locations", icon: MapPinned, auch: ["/rooms"], unten: { platz: 4 } },
  { titel: "Gegenstände", href: "/items", icon: Package },
  { titel: "Einkaufen", href: "/shopping", icon: ShoppingCart, unten: { platz: 5 } },
  { titel: "Einstellungen", href: "/settings", icon: Settings },
];

export function sichtbar(darfSchreiben: boolean): NavPunkt[] {
  return NAVIGATION.filter((p) => darfSchreiben || !p.nurSchreiben);
}

/** Einträge der unteren Leiste in ihrer Reihenfolge. */
export function untereLeiste(punkte: NavPunkt[]) {
  return punkte
    .filter((p) => p.unten)
    .map((p) => ({ href: p.href, titel: p.unten?.titel ?? p.titel, icon: p.unten?.icon ?? p.icon, platz: p.unten?.platz ?? 0, punkt: p }))
    .sort((a, b) => a.platz - b.platz);
}

/** Gehört die offene Adresse zu diesem Punkt? Die Startseite nur genau. */
export function istAktiv(punkt: NavPunkt, pfad: string): boolean {
  if (punkt.href === "/") return pfad === "/";
  return [punkt.href, ...(punkt.auch ?? [])].some((p) => pfad === p || pfad.startsWith(`${p}/`));
}
