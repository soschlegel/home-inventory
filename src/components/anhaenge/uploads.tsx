"use client";

import { AlertCircle, ChevronDown, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { entferne, useAuftraege, useSichtbareOrte, versucheErneut, type Auftrag } from "@/lib/hochladen";

async function erreichbar(): Promise<boolean> {
  try {
    await fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return true;
  } catch {
    return false;
  }
}

/** Laufende und gescheiterte Uploads, je Datei eine Zeile */
export function UploadZeilen({ auftraege, mitOrt }: { auftraege: readonly Auftrag[]; mitOrt?: boolean }) {
  return (
    <ul aria-label="Uploads" className="flex flex-col gap-1">
      {auftraege.map((a) => (
        <li key={a.nr} className={cn("flex min-w-0 items-center gap-3 rounded-lg py-1.5 pr-1 pl-3 text-sm", a.stand === "fehler" ? "bg-fehler-weich" : "bg-flaeche-2")}>
          {a.stand === "fehler" ? <AlertCircle className="size-4 shrink-0 text-fehler" aria-hidden /> : <Loader2 className="size-4 shrink-0 text-gedaempft motion-safe:animate-spin" aria-hidden />}
          <div className="min-w-0 flex-1 py-0.5">
            <p className="truncate font-medium">{a.datei.name}</p>
            {mitOrt && <p className="truncate text-xs text-gedaempft">zu „{a.ortName}“</p>}
            {a.stand === "fehler" ? (
              <>
                <p role="alert" className="break-words text-fehler">
                  {a.meldung}
                </p>
                <button type="button" onClick={() => versucheErneut(a.nr)} className="inline-flex min-h-11 items-center font-semibold text-fehler underline underline-offset-4 lg:pointer-fine:min-h-7">
                  Erneut versuchen
                </button>
              </>
            ) : (
              <progress aria-label={`${a.datei.name} wird hochgeladen`} value={a.fortschritt} max={1} className="fortschritt mt-1.5 mb-1 block h-1.5 w-full" />
            )}
          </div>
          <Button variante="geist" groesse="icon" aria-label={a.stand === "fehler" ? `${a.datei.name} verwerfen` : `${a.datei.name} abbrechen`} onClick={() => entferne([a.nr])} className={cn(a.stand === "fehler" && "self-start", a.stand === "fertig" && "invisible")}>
            <X aria-hidden />
          </Button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Einmal je Seite im Rahmen: lädt die Seite nach jedem fertigen Upload neu und zeigt Uploads, deren Ort gerade nicht zu sehen ist,
 * etwa nach „Speichern und nächster“. Zugeklappt, damit sie am Handy beim Weitererfassen nichts verdeckt.
 */
export function UploadAnzeige() {
  const router = useRouter();
  const auftraege = useAuftraege();
  const sichtbar = useSichtbareOrte();
  const [laedt, starte] = useTransition();
  const gezeigt = useRef<number[]>([]);
  const fertige = auftraege.filter((a) => a.stand === "fertig").map((a) => a.nr).join();

  useEffect(() => {
    if (!fertige) return;
    let vorbei = false;
    void (async () => {
      // Ohne Verbindung lüde Next.js statt der Daten die ganze Seite neu, und die übrigen Uploads gingen verloren.
      while (!vorbei && !(await erreichbar())) await new Promise((weiter) => window.setTimeout(weiter, 2000));
      if (vorbei) return;
      gezeigt.current = fertige.split(",").map(Number);
      starte(() => router.refresh());
    })();
    return () => {
      vorbei = true;
    };
  }, [fertige, router]);

  // Erst wenn die neue Seite dasteht, verschwindet die Zeile: So ist das Foto nie weder hier noch dort.
  useEffect(() => {
    if (laedt || gezeigt.current.length === 0) return;
    const weg = gezeigt.current;
    gezeigt.current = [];
    entferne(weg);
  }, [laedt]);

  const andere = auftraege.filter((a) => !sichtbar.has(a.ort));
  if (andere.length === 0) return null;
  const fehler = andere.filter((a) => a.stand === "fehler").length;
  const Icon = fehler > 0 ? AlertCircle : Loader2;
  return (
    <section aria-label="Hochladen" className="fixed inset-x-2 top-15 z-40 rounded-xl border border-rand-stark bg-flaeche shadow-lg sm:left-auto sm:w-96 lg:inset-x-auto lg:top-auto lg:right-6 lg:bottom-6">
      <details className="group">
        <summary className="flex min-h-11 items-center gap-2.5 rounded-xl px-4 text-sm font-semibold">
          <Icon className={cn("size-4 shrink-0", fehler > 0 ? "text-fehler" : "text-gedaempft motion-safe:animate-spin")} aria-hidden />
          <span role="status" className={cn("min-w-0 flex-1", fehler > 0 && "text-fehler")}>
            {fehler > 0 ? `${fehler === 1 ? "1 Datei wurde" : `${fehler} Dateien wurden`} nicht hochgeladen` : `${andere.length === 1 ? "1 Datei wird" : `${andere.length} Dateien werden`} hochgeladen`}
          </span>
          <ChevronDown className="size-4 shrink-0 text-gedaempft transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="max-h-[40dvh] overflow-y-auto px-3 pb-3">
          <UploadZeilen auftraege={andere} mitOrt />
        </div>
      </details>
    </section>
  );
}
