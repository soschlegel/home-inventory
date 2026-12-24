import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { FELD_HOEHE, FELD_KLASSEN } from "./felder";

export function Eingabefeld({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn(FELD_KLASSEN, FELD_HOEHE, className)} {...rest} />;
}
