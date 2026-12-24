"use client";

// Detailfeld: ein Eintrag rechts neben seiner Liste (ab 1024 px) bzw. als ganze Seite (Handy). Die Adresse trägt den
// Eintrag als Suchparameter `detail`; der Server lädt ihn und übergibt ihn hier. Benutzung in einer Seite:
//
// const { detail } = await searchParams;
// const ort = typeof detail === "string" ? await ladeOrt(akteur, detail) : null;
// return (
//   <MitDetailfeld detail={ort && <Detailfeld id={ort.id} titel={ort.name}>…</Detailfeld>}>
//     <Seitenkopf titel="Orte" />
//     … <DetailLink id={o.id}>{o.name}</DetailLink> …
//   </MitDetailfeld>
// );
//
// Öffnen legt einen Eintrag im Browserverlauf an, der Wechsel zu einem anderen Eintrag ersetzt ihn: „Zurück“ schließt
// immer. Escape und der Knopf schließen ebenso; offene Eingaben schützt `EingabeSchutz`.

import { ArrowLeft, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { EingabeSchutz } from "@/components/formular/eingabe-schutz";
import { useEingabeSchutz } from "@/components/formular/schutz-kontext";
import { cn } from "@/lib/cn";
import { mitDetail } from "@/lib/detail-adresse";
import { Button } from "./button";

/** Wie das offene Detailfeld geöffnet wurde. Je Browser-Tab gibt es höchstens eines, darum genügt eine Variable. */
const oeffnung = {
  /** über einen Link der Liste: Schließen geht im Verlauf zurück */
  ausListe: false,
  /** gerade angeklickt: Der Fokus soll ins Detailfeld */
  fokus: false,
  /** Stand der Liste beim Öffnen; am Handy ist sie dann ausgeblendet */
  scrollY: 0,
};

/** Link in der Liste, der einen Eintrag im Detailfeld öffnet. */
export function DetailLink({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const pfad = usePathname();
  const suche = useSearchParams();
  const offen = suche.get("detail");
  return (
    <Link
      href={mitDetail(pfad, suche.toString(), id)}
      replace={offen !== null}
      scroll={false}
      data-detail={id}
      aria-current={offen === id ? "true" : undefined}
      onNavigate={() => {
        oeffnung.fokus = true;
        if (offen !== null) return;
        oeffnung.ausListe = true;
        oeffnung.scrollY = window.scrollY;
      }}
      className={className}
    >
      {children}
    </Link>
  );
}

/** Liste (`children`) und daneben das Detailfeld, wenn eines offen ist. */
export function MitDetailfeld({ detail, children }: { detail: ReactNode; children: ReactNode }) {
  return (
    <div className={cn(Boolean(detail) && "mit-detail-offen")}>
      <div className="mit-detail-liste">{children}</div>
      {detail}
    </div>
  );
}

interface DetailfeldProps {
  id: string;
  titel: ReactNode;
  /** Zeile unter dem Titel, z. B. der Pfad des Orts */
  untertitel?: ReactNode;
  /** Knöpfe neben dem Schließen-Knopf */
  aktionen?: ReactNode;
  children: ReactNode;
}

export function Detailfeld(props: DetailfeldProps) {
  const pfad = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  const { id } = props;

  useEffect(() => {
    if (oeffnung.fokus) {
      oeffnung.fokus = false;
      if (oeffnung.ausListe && !window.matchMedia("(width >= 64rem)").matches) window.scrollTo(0, 0);
      ref.current?.querySelector<HTMLElement>("[data-detail-titel]")?.focus({ preventScroll: true });
    }
  }, [id]);

  // Geschlossen: Fokus zurück auf den Link des Eintrags, am Handy an die alte Stelle der Liste. Geprüft wird erst nach dem
  // Zeichnen; ist das Detailfeld dann noch da (doppelter Effektlauf in der Entwicklung), ist nichts zu tun.
  const letzteId = useRef(id);
  useEffect(() => {
    letzteId.current = id;
  }, [id]);
  useEffect(() => {
    const element = ref.current;
    return () => {
      requestAnimationFrame(() => {
        if (element?.isConnected) return;
        const ausListe = oeffnung.ausListe;
        oeffnung.ausListe = false;
        if (window.location.pathname !== pfad) return;
        if (ausListe && !window.matchMedia("(width >= 64rem)").matches) window.scrollTo(0, oeffnung.scrollY);
        const link = document.querySelector<HTMLElement>(`[data-detail="${CSS.escape(letzteId.current)}"]`);
        (link ?? document.getElementById("inhalt"))?.focus({ preventScroll: ausListe });
      });
    };
  }, [pfad]);

  return (
    <div ref={ref} className="detailfeld flex min-w-0 flex-col lg:overflow-hidden lg:rounded-xl lg:border lg:border-rand lg:bg-flaeche lg:shadow-karte">
      <EingabeSchutz key={id} className="flex min-h-0 flex-1 flex-col">
        <Inhalt {...props} />
      </EingabeSchutz>
    </div>
  );
}

/** Schließt das umgebende Detailfeld, bei offenen Eingaben erst nach Rückfrage. */
export function useDetailSchliessen(): () => void {
  const router = useRouter();
  const pfad = usePathname();
  const suche = useSearchParams();
  const schutz = useEingabeSchutz();
  return () =>
    schutz?.frage(() => {
      if (oeffnung.ausListe) router.back();
      else router.replace(mitDetail(pfad, suche.toString(), null), { scroll: false });
    });
}

function Inhalt({ titel, untertitel, aktionen, children }: DetailfeldProps) {
  const schliessen = useDetailSchliessen();
  const titelId = useId();

  const schliessenRef = useRef(schliessen);
  useEffect(() => {
    schliessenRef.current = schliessen;
  });
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      // Ein offenes Popup schließt sich selbst.
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing || document.querySelector("dialog[open]")) return;
      // Sonst schlösse derselbe Tastendruck die Rückfrage gleich wieder.
      e.preventDefault();
      schliessenRef.current();
    };
    document.addEventListener("keydown", taste);
    return () => document.removeEventListener("keydown", taste);
  }, []);

  return (
    <section aria-labelledby={titelId} className="flex min-h-0 flex-1 flex-col">
      <div className="-ml-3 lg:hidden">
        <Button variante="geist" onClick={schliessen}>
          <ArrowLeft aria-hidden />
          Zurück
        </Button>
      </div>
      <header className="flex items-start gap-2 pt-2 pb-4 lg:border-b lg:border-rand lg:px-5 lg:py-4">
        <div className="min-w-0 flex-1 lg:pt-1">
          <h2
            id={titelId}
            data-detail-titel
            tabIndex={-1}
            className="text-2xl font-semibold tracking-tight break-words outline-none lg:text-lg"
          >
            {titel}
          </h2>
          {untertitel && <div className="mt-1 text-sm text-gedaempft">{untertitel}</div>}
        </div>
        {aktionen}
        <span className="-mr-2 hidden lg:block">
          <Button variante="geist" groesse="icon" onClick={schliessen} aria-label="Detailfeld schließen" title="Schließen (Esc)">
            <X aria-hidden />
          </Button>
        </span>
      </header>
      <div className="min-h-0 flex-1 lg:overflow-y-auto lg:px-5 lg:py-5">{children}</div>
    </section>
  );
}
