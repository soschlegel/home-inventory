import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariante = "primaer" | "sekundaer" | "geist" | "gefahr";
export type ButtonGroesse = "klein" | "normal" | "icon";

const VARIANTEN: Record<ButtonVariante, string> = {
  primaer: "bg-akzent text-akzent-text shadow-karte hover:bg-akzent-hover",
  sekundaer: "border border-rand-stark bg-flaeche text-text shadow-karte hover:bg-flaeche-2",
  geist: "text-gedaempft hover:bg-flaeche-2 hover:text-text",
  gefahr: "bg-fehler text-fehler-text shadow-karte hover:opacity-90",
};

// Zum Berühren mindestens 44 px; mit der Maus ab 1024 px dichter.
const GROESSEN: Record<ButtonGroesse, string> = {
  klein: "h-11 gap-1.5 px-3.5 text-sm lg:pointer-fine:h-9 lg:pointer-fine:px-3",
  normal: "h-11 gap-2 px-4 text-sm lg:pointer-fine:h-10",
  icon: "size-11 lg:pointer-fine:size-9",
};

/** Klassen eines Buttons, z. B. für Links, die wie ein Button aussehen sollen. */
export function buttonKlassen(variante: ButtonVariante = "primaer", groesse: ButtonGroesse = "normal") {
  return cn(
    "inline-flex shrink-0 items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors",
    "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
    VARIANTEN[variante],
    GROESSEN[groesse],
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: ButtonVariante;
  groesse?: ButtonGroesse;
}

export function Button({ variante, groesse, className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={cn(buttonKlassen(variante, groesse), className)} {...rest} />;
}
