import {
  Apple, Archive, Armchair, Baby, Bath, BedDouble, Bike, BookOpen, Box, Cable, Car, Container, CookingPot, DoorOpen, Dumbbell,
  Folder, Gift, Hammer, House, Inbox, LampDesk, Laptop, Lightbulb, Luggage, Package, Paintbrush, Pill, Refrigerator, Rows3,
  ShelvingUnit, Shirt, ShoppingBasket, Snowflake, Sofa, Sprout, Tent, Toilet, Toolbox, Trees, Utensils, Wardrobe, Warehouse,
  WashingMachine, Wine, type LucideIcon, type LucideProps,
} from "lucide-react";
import { istSymbolName, type SymbolName } from "@/lib/symbole";

const BILDER: Record<SymbolName, LucideIcon> = {
  house: House, sofa: Sofa, armchair: Armchair, "bed-double": BedDouble, baby: Baby, "cooking-pot": CookingPot,
  utensils: Utensils, bath: Bath, toilet: Toilet, "lamp-desk": LampDesk, "washing-machine": WashingMachine,
  "door-open": DoorOpen, warehouse: Warehouse, car: Car, trees: Trees, tent: Tent, wardrobe: Wardrobe,
  "shelving-unit": ShelvingUnit, "rows-3": Rows3, inbox: Inbox, package: Package, box: Box, archive: Archive,
  container: Container, refrigerator: Refrigerator, snowflake: Snowflake, luggage: Luggage, "shopping-basket": ShoppingBasket,
  toolbox: Toolbox, folder: Folder, hammer: Hammer, paintbrush: Paintbrush, lightbulb: Lightbulb, cable: Cable, laptop: Laptop,
  "book-open": BookOpen, shirt: Shirt, pill: Pill, wine: Wine, apple: Apple, sprout: Sprout, bike: Bike, dumbbell: Dumbbell,
  gift: Gift,
};

/** Symbol zu einem gespeicherten Namen; unbekannte und fehlende Namen zeigen die Kiste. */
export function Symbol({ name, ...rest }: { name: string | null } & Omit<LucideProps, "name">) {
  const Bild = istSymbolName(name) ? BILDER[name] : Box;
  return <Bild aria-hidden {...rest} />;
}
