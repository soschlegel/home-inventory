import { SearchX } from "lucide-react";
import Link from "next/link";
import { buttonKlassen } from "./button";

/** Inhalt der Seiten „nicht gefunden“ (`not-found.tsx`) mit Rückweg. */
export function NichtGefunden() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-16 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-akzent-weich text-akzent-weich-text">
        <SearchX className="size-6" aria-hidden />
      </div>
      <h1 className="text-lg font-semibold tracking-tight">Nicht gefunden</h1>
      <p className="mt-1 mb-5 text-sm text-gedaempft">Diese Seite gibt es nicht, oder der Eintrag wurde gelöscht.</p>
      <Link href="/" className={buttonKlassen("sekundaer")}>
        Zur Startseite
      </Link>
    </div>
  );
}
