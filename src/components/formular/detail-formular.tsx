"use client";

import { useDetailSchliessen } from "@/components/ui/detailfeld";
import { DatenFormular, type DatenFormularProps } from "./daten-formular";

/** Formular in einem Detailfeld, das nach dem Speichern schließt. */
export function DetailFormular(props: Omit<DatenFormularProps, "onErfolg" | "onAbbrechen">) {
  const schliessen = useDetailSchliessen();
  return <DatenFormular {...props} onErfolg={schliessen} onAbbrechen={schliessen} />;
}
