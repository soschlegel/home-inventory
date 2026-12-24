import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/**
 * Tabelle mit Rahmen und waagerechtem Scrollen, wenn sie nicht passt. Der Rahmen ist ein Container: Spalten blenden sich
 * nach der Breite der Tabelle ein (`hidden @xl:table-cell`), nicht nach der des Fensters – neben einem Detailfeld zeigt sie
 * so weniger, über die ganze Breite mehr.
 */
export function Tabelle({ className, ...rest }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="tabellenbreite @container relative overflow-x-auto rounded-xl border border-rand bg-flaeche shadow-karte">
      <table className={cn("w-full border-collapse text-sm", className)} {...rest} />
    </div>
  );
}

export function TabellenKopf(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...props} />;
}

export function TabellenRumpf({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-rand", className)} {...rest} />;
}

/** `aktiv`: Zeile, deren Eintrag im Detailfeld offen ist. */
export function Zeile({ aktiv, className, ...rest }: HTMLAttributes<HTMLTableRowElement> & { aktiv?: boolean }) {
  return <tr className={cn("relative transition-colors", aktiv ? "bg-akzent-weich" : "hover:bg-flaeche-2", className)} {...rest} />;
}

export function KopfZelle({ className, rechts, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { rechts?: boolean }) {
  return (
    <th
      scope="col"
      className={cn("border-b border-rand px-4 py-2.5 text-xs font-medium text-gedaempft", rechts ? "text-right" : "text-left", className)}
      {...rest}
    />
  );
}

export function Zelle({ className, rechts, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { rechts?: boolean }) {
  return <td className={cn("h-12 px-4 py-2 align-middle", rechts && "text-right tabular-nums", className)} {...rest} />;
}
