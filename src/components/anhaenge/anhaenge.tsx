"use client";

// Anzeige der Anhänge eines Gegenstands, Exemplars oder Lagerorts: `Fotos` und `Dokumente` stehen einzeln, damit die Seite sie
// dort einordnet, wo sie hingehören. Uploads, Ziehen und Einfügen gehören zu `Dokumente` bzw. `NurHinzufuegen`; eins von beiden
// steht je Ort genau einmal auf der Seite.

import { ChevronRight, FileText } from "lucide-react";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { ANHANG_ARTEN, anhangName, dateiAdresse, istBild, zeigeGroesse, type AnhangAnzeige } from "@/lib/anhang";
import { cn } from "@/lib/cn";
import { ladeHoch, useAuftraege, zeigeOrtSelbst } from "@/lib/hochladen";
import { useAblage } from "./ablage";
import { Grossansicht, useGrossansicht } from "./grossansicht";
import { DateiKnoepfe, HinzufuegenKnopf } from "./hinzufuegen";
import { UploadZeilen } from "./uploads";
import { Foto, Vorschaubild } from "./vorschaubild";
import { AnhangWerkzeuge } from "./werkzeuge";

interface AnhaengeProps {
  /** „gegenstand:<id>“ usw. */
  ort: string;
  ortName: string;
  anhaenge: AnhangAnzeige[];
  schreiben: boolean;
  verwalten: boolean;
}

const HOECHSTENS_KACHELN = 11;
const KNOPF = "block overflow-hidden rounded-lg bg-flaeche-2";

/** Hauptfoto groß, weitere als Reihe darunter; `klein` nur die Reihe. Ohne Fotos nichts. */
export function Fotos({ ort, ortName, anhaenge, schreiben, verwalten, klein }: AnhaengeProps & { klein?: boolean }) {
  const ansicht = useGrossansicht();
  const auftraege = useAuftraege().filter((a) => a.ort === ort && a.beiFotos);
  const fotos = anhaenge.filter((a) => a.art === "FOTO");
  if (fotos.length === 0) return null;
  const haupt = klein ? null : fotos[0];
  const reihe = haupt ? fotos.slice(1) : fotos;
  const zuViele = reihe.length > HOECHSTENS_KACHELN + 1;
  const kacheln = zuViele ? reihe.slice(0, HOECHSTENS_KACHELN) : reihe;
  const nenne = (f: AnhangAnzeige) => f.titel ?? `Foto ${fotos.indexOf(f) + 1} von ${ortName}`;
  return (
    <section aria-label="Fotos" className="flex min-w-0 flex-col gap-2">
      {haupt && (
        <button type="button" onClick={() => ansicht.oeffne(haupt.id)} className={cn(KNOPF, "aspect-[4/3] w-full cursor-zoom-in rounded-xl border border-rand")}>
          <Foto id={haupt.id} alt={nenne(haupt)} kante={480} gross="(width >= 64rem) 32rem, 100vw" className="size-full object-contain" />
        </button>
      )}
      {(kacheln.length > 0 || schreiben) && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-2">
          {kacheln.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => ansicht.oeffne(f.id)} className={cn(KNOPF, "aspect-square w-full cursor-zoom-in")}>
                <Foto id={f.id} alt={nenne(f)} kante={160} className="size-full object-cover" />
              </button>
            </li>
          ))}
          {zuViele && (
            <li>
              <button type="button" onClick={() => ansicht.oeffne(reihe[HOECHSTENS_KACHELN].id)} className={cn(KNOPF, "aspect-square w-full text-sm font-semibold hover:bg-rand")}>
                <span aria-hidden>+{reihe.length - HOECHSTENS_KACHELN}</span>
                <span className="sr-only">{reihe.length - HOECHSTENS_KACHELN} weitere Fotos zeigen</span>
              </button>
            </li>
          )}
          {schreiben && (
            <li>
              <HinzufuegenKnopf kachel className="w-full" onDateien={(d) => ladeHoch(ort, ortName, d, true)} />
            </li>
          )}
        </ul>
      )}
      {auftraege.length > 0 && <UploadZeilen auftraege={auftraege} />}
      {ansicht.offen && <Grossansicht offen={ansicht.offen} onZu={ansicht.zu} fotos={fotos} alle={anhaenge} ort={ort} ortName={ortName} schreiben={schreiben} verwalten={verwalten} />}
    </section>
  );
}

/** Dokumente als Liste, laufende Uploads und für Schreibende der Weg zum Hinzufügen. Betrachter sehen ohne Dokumente nichts. */
export function Dokumente({ ort, ortName, anhaenge, schreiben, verwalten, ohneKarte }: AnhaengeProps & { ohneKarte?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const ansicht = useGrossansicht();
  const hatFotos = anhaenge.some((a) => a.art === "FOTO");
  const auftraege = useAuftraege().filter((a) => a.ort === ort && !(a.beiFotos && hatFotos));
  const ziel = useAblage(ref, (d) => ladeHoch(ort, ortName, d), schreiben);
  useEffect(() => (schreiben ? zeigeOrtSelbst(ort) : undefined), [ort, schreiben]);

  const dokumente = anhaenge.filter((a) => a.art !== "FOTO");
  if (dokumente.length === 0 && !schreiben) return null;
  // Neben Fotos steht schon die Kachel zum Hinzufügen: Ohne Dokumente bleibt dieser Bereich leer, nimmt aber weiter Dateien an.
  if (anhaenge.length > 0 && dokumente.length === 0 && auftraege.length === 0) {
    return (
      <div ref={ref} className={cn("min-w-0", !ziel && "hidden")}>
        <p className="rounded-xl border-2 border-dashed border-akzent px-5 py-6 text-center text-sm font-medium">Zum Hinzufügen loslassen</p>
      </div>
    );
  }
  const titel = dokumente.length === anhaenge.length && schreiben ? "Fotos und Dokumente" : dokumente.length === 0 ? "Hochladen" : "Dokumente";
  const inhalt = (
    <>
      {dokumente.length > 0 && (
        <ul className="-mx-2 flex flex-col">
          {dokumente.map((a) => (
            <li key={a.id} className="relative flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-flaeche-2">
              {istBild(a.mimeTyp) ? (
                <Vorschaubild id={a.id} />
              ) : (
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-flaeche-2 text-gedaempft">
                  <FileText className="size-5" aria-hidden />
                </span>
              )}
              <div className="min-w-0 flex-1">
                {istBild(a.mimeTyp) ? (
                  <button type="button" onClick={() => ansicht.oeffne(a.id)} className={DOKUMENT_NAME}>
                    {anhangName(a)}
                  </button>
                ) : (
                  <a href={dateiAdresse(a.id)} target="_blank" rel="noopener" className={DOKUMENT_NAME}>
                    {anhangName(a)}
                    <span className="sr-only"> (öffnet in neuem Tab)</span>
                  </a>
                )}
                <p className="text-sm text-gedaempft">
                  {ANHANG_ARTEN[a.art]} · {zeigeGroesse(a.groesse)}
                </p>
              </div>
              {schreiben ? (
                <span className="relative flex shrink-0">
                  <AnhangWerkzeuge a={a} verwalten={verwalten} />
                </span>
              ) : (
                <ChevronRight className="size-4 shrink-0 text-gedaempft" aria-hidden />
              )}
            </li>
          ))}
        </ul>
      )}
      {auftraege.length > 0 && <UploadZeilen auftraege={auftraege} />}
      {schreiben && <DateiKnoepfe onDateien={(d) => ladeHoch(ort, ortName, d)} />}
      {ansicht.offen && (
        <Grossansicht offen={ansicht.offen} onZu={ansicht.zu} fotos={dokumente.filter((a) => istBild(a.mimeTyp))} alle={anhaenge} ort={ort} ortName={ortName} schreiben={schreiben} verwalten={verwalten} />
      )}
    </>
  );
  const hervorgehoben = ziel && "outline-2 outline-offset-2 outline-akzent";
  return (
    <div ref={ref} className="min-w-0">
      {ohneKarte ? (
        <section aria-label={titel} className={cn("flex flex-col gap-3 rounded-lg", hervorgehoben)}>
          {inhalt}
        </section>
      ) : (
        <Karte className={cn(hervorgehoben)}>
          <KarteKopf titel={titel} />
          <div className="flex flex-col gap-3 px-5 pt-3 pb-5">{inhalt}</div>
        </Karte>
      )}
    </div>
  );
}

const DOKUMENT_NAME = "line-clamp-2 text-left font-medium break-words after:absolute after:inset-0";

/** Nur ein Knopf für eine Seite, auf der noch nichts hängt; Ziehen und Einfügen gehen trotzdem. */
export function NurHinzufuegen({ ort, ortName }: { ort: string; ortName: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const nimm = useCallback((d: File[]) => ladeHoch(ort, ortName, d), [ort, ortName]);
  const ziel = useAblage(ref, nimm);
  return (
    <span ref={ref} className={cn("rounded-lg", ziel && "outline-2 outline-akzent")}>
      <HinzufuegenKnopf onDateien={nimm} />
    </span>
  );
}

/** Fotos und Dokumente untereinander, für Detailfeld und Ortsseite */
export function AnhaengeBlock(props: AnhaengeProps & { klein?: boolean; children?: ReactNode }) {
  const { klein, children, ...rest } = props;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Fotos {...rest} klein={klein} />
      <Dokumente {...rest} ohneKarte={klein} />
      {children}
    </div>
  );
}
