"use client";

import { LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { UploadAnzeige } from "@/components/anhaenge/uploads";
import { Button, buttonKlassen } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { beendeWarteschlange, starteWarteschlange } from "@/lib/einkauf-warteschlange";
import { wuenscheSuchFokus } from "@/lib/such-fokus";
import { MarkenZeichen } from "./marke";
import { istAktiv, sichtbar, untereLeiste, type NavPunkt } from "./navigation";
import { SEITEN_KLASSE, seitenbreite } from "./seitenbreite";
import { ThemaUmschalter } from "./thema-umschalter";

interface NutzerAnzeige {
  id: string;
  name: string;
  rolle: string;
}

interface RahmenProps {
  nutzer: NutzerAnzeige;
  darfSchreiben: boolean;
  abmelden: () => Promise<void>;
  version: string;
  children: ReactNode;
}

/** Rahmen der geschützten Seiten: ab 1024 px Seitenleiste, am Handy Kopfzeile mit Menü und untere Leiste. */
export function Rahmen({ nutzer, darfSchreiben, abmelden, version, children }: RahmenProps) {
  const pfad = usePathname();
  const punkte = sichtbar(darfSchreiben);
  useEffect(starteSuchTaste, []);
  useEffect(() => starteWarteschlange(nutzer.id), [nutzer.id]);
  const fuss = <Fuss nutzer={nutzer} abmelden={abmelden} version={version} />;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a href="#inhalt" className="sr-only z-50 rounded-lg bg-flaeche px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Zum Inhalt springen
      </a>

      <aside className="hidden border-r border-rand bg-flaeche lg:block">
        <div className="sticky top-0 flex h-dvh flex-col gap-4 px-3 py-4">
          <Marke />
          <nav aria-label="Hauptnavigation" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
            {punkte
              .filter((p) => p.knopf)
              .map((p) => (
                <Link key={p.href} href={p.href} aria-current={istAktiv(p, pfad) ? "page" : undefined} className={cn(buttonKlassen(), "mb-3")}>
                  <p.icon aria-hidden />
                  {p.titel}
                </Link>
              ))}
            <NavListe punkte={punkte.filter((p) => !p.knopf)} pfad={pfad} />
          </nav>
          {fuss}
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-rand bg-flaeche px-2 lg:hidden">
        <Marke />
        <HandyMenue punkte={punkte.filter((p) => !p.unten)} pfad={pfad}>
          {fuss}
        </HandyMenue>
      </header>

      <main id="inhalt" tabIndex={-1} className="min-w-0 outline-none">
        <div className={SEITEN_KLASSE[seitenbreite(pfad)]}>{children}</div>
      </main>

      <UploadAnzeige />

      <nav
        aria-label="Hauptnavigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-rand bg-flaeche pb-(--rand-unten) lg:hidden"
      >
        <ul className="mx-auto flex h-(--leiste-unten) max-w-md">
          {untereLeiste(punkte).map(({ href, titel, icon: Icon, punkt }) => {
            const aktiv = istAktiv(punkt, pfad);
            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  onClick={href === "/" ? wuenscheSuchFokus : undefined}
                  aria-current={aktiv ? "page" : undefined}
                  className={cn("flex h-full flex-col items-center justify-center gap-1 text-xs font-medium", aktiv ? "text-akzent-weich-text" : "text-gedaempft")}
                >
                  <span className={cn("flex h-7 w-14 items-center justify-center rounded-full transition-colors", aktiv && "bg-akzent-weich")}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {titel}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

/** Die Taste „/“ führt von überall ins Suchfeld der Startseite, außer beim Tippen und in Popups. */
function starteSuchTaste() {
  const taste = (e: KeyboardEvent) => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const ziel = e.target as HTMLElement;
    if (ziel.isContentEditable || ziel.closest("input, textarea, select") || document.querySelector("dialog[open]")) return;
    e.preventDefault();
    wuenscheSuchFokus();
    // Über den Link statt über den Router: So fragt der Schutz ungespeicherter Eingaben nach.
    if (window.location.pathname !== "/") document.querySelector<HTMLAnchorElement>('a[href="/"]')?.click();
  };
  document.addEventListener("keydown", taste);
  return () => document.removeEventListener("keydown", taste);
}

function Marke() {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-lg px-2">
      <MarkenZeichen />
      <span className="font-semibold tracking-tight">Hausinventar</span>
    </Link>
  );
}

function NavListe({ punkte, pfad, beiKlick }: { punkte: NavPunkt[]; pfad: string; beiKlick?: () => void }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {punkte.map((p) => {
        const aktiv = istAktiv(p, pfad);
        return (
          <li key={p.href}>
            <Link
              href={p.href}
              onClick={beiKlick}
              aria-current={aktiv ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium transition-colors lg:text-sm lg:pointer-fine:min-h-9",
                aktiv ? "bg-akzent-weich text-akzent-weich-text" : "text-gedaempft hover:bg-flaeche-2 hover:text-text",
              )}
            >
              <p.icon className="size-[1.125rem] shrink-0" aria-hidden />
              {p.titel}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Menü am Handy: alles, was nicht in der unteren Leiste steht, dazu Farbschema und Abmelden. */
function HandyMenue({ punkte, pfad, children }: { punkte: NavPunkt[]; pfad: string; children: ReactNode }) {
  const [offen, setOffen] = useState(false);
  return (
    <>
      <Button variante="geist" groesse="icon" aria-label="Menü" aria-haspopup="dialog" onClick={() => setOffen(true)}>
        <Menu className="size-5!" aria-hidden />
      </Button>
      <Dialog offen={offen} onSchliessen={() => setOffen(false)} titel="Menü">
        <nav aria-label="Weitere Seiten" className="-mx-3 mb-4">
          <NavListe punkte={punkte} pfad={pfad} beiKlick={() => setOffen(false)} />
        </nav>
        {children}
      </Dialog>
    </>
  );
}

function Fuss({ nutzer, abmelden, version }: { nutzer: NutzerAnzeige; abmelden: () => Promise<void>; version: string }) {
  return (
    <div className="flex flex-col gap-3 border-t border-rand pt-4">
      <div className="flex items-center justify-between gap-2 lg:px-2">
        <span className="text-xs text-gedaempft">Version {version}</span>
        <ThemaUmschalter />
      </div>
      <div className="flex items-center gap-2 lg:pl-2">
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate font-medium">{nutzer.name}</p>
          <p className="truncate text-xs text-gedaempft">{nutzer.rolle}</p>
        </div>
        <form
          action={async () => {
            await beendeWarteschlange();
            await abmelden();
          }}
        >
          <Button type="submit" variante="geist" groesse="icon" aria-label="Abmelden" title="Abmelden">
            <LogOut aria-hidden />
          </Button>
        </form>
      </div>
    </div>
  );
}
