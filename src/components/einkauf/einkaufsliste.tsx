"use client";

// Die Einkaufsliste am Handy im Laden: Geschäft wählen, abhaken, einbuchen. Alles bis auf das Einbuchen geht auf der geöffneten Seite
// auch ohne Netz (src/lib/einkauf-warteschlange.ts).

import { Check, CloudOff, ListChecks, MoreVertical, PackageCheck, Store } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { aufListeSetzen, einkaufStarten, geschaefteSetzen } from "@/app/(app)/shopping/aktionen";
import { geschaeftAnlegenSchnell } from "@/app/(app)/settings/lists/aktionen";
import { GeschaefteWahl } from "@/components/bestand/gruppen-wahl";
import { Button } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { zeigeFehler, zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { cn } from "@/lib/cn";
import { geschaefteVon, neuerHaken, sichtFuer, type AbschnittArt, type Einkaufsliste as Liste, type GeschaeftName, type Haken, type ListenEintrag, type SichtEintrag } from "@/lib/einkauf";
import { aendere, anzahlAusstehend, gleicheAb, neueKennung, setzeListe, useEinkaufsliste } from "@/lib/einkauf-warteschlange";
import { zeigeMenge } from "@/lib/menge";
import { speichere, useGespeichert } from "@/lib/zuletzt";
import { Ergaenzen } from "./ergaenzen";
import { OHNE_NETZ, PostenDialog } from "./posten-dialog";

const GEWAEHLT = "einkauf-geschaeft";

/** Zusätzlich als Cookie: So zeigt schon die erste Fassung der Seite das Geschäft vom letzten Mal, ohne umzuspringen. */
function waehleGeschaeft(id: string | null) {
  speichere(GEWAEHLT, id);
  document.cookie = `${GEWAEHLT}=${id ?? ""}; Path=/shopping; Max-Age=${id ? 31_536_000 : 0}; SameSite=Lax`;
}

/** So lange bleibt eine berührte Zeile an ihrem Platz, damit beim schnellen Abhaken nichts unter dem Finger wegrutscht. */
const NACHLAUF_MS = 1500;
const GAENGIGE = ["Lidl", "REWE", "Aldi", "EDEKA", "Kaufland", "Penny", "Netto", "dm", "Rossmann"];
const SORTEN_KNOEPFE = 4;

export function Einkaufsliste({ anfang, anfangsGeschaeft, darfSchreiben, children }: { anfang: Liste; anfangsGeschaeft: string | null; darfSchreiben: boolean; children?: ReactNode }) {
  const { liste, ausstehend, netz } = useEinkaufsliste();
  const { eintraege, geschaefte, entwuerfe } = liste ?? anfang;
  useEffect(() => setzeListe(anfang), [anfang]);
  useEffect(() => void gleicheAb(), []);

  const gemerkt = useGespeichert(GEWAEHLT, anfangsGeschaeft);
  const geschaeft = geschaefte.find((g) => g.id === gemerkt) ?? null;
  const geschaeftId = geschaeft?.id ?? null;

  /** Eben Berührtes und wo es vorher stand (abgehakt oder nicht) */
  const [verweilt, setVerweilt] = useState<ReadonlyMap<string, boolean>>(new Map());
  const uhr = useRef(0);
  useEffect(() => () => window.clearTimeout(uhr.current), []);
  const [offen, setOffen] = useState<string | null>(null);

  const gehakt = (e: ListenEintrag) => verweilt.get(e.schluessel) ?? e.haken !== null;
  const sicht = sichtFuer(eintraege, geschaeftId, gehakt);
  // Was in einem anderen Geschäft abgehakt wurde, gehört nicht zu diesem Einkauf.
  const abgehakt = eintraege.filter((e) => e.haken && (!geschaeftId || !e.haken.geschaeftId || e.haken.geschaeftId === geschaeftId)).length;
  const imDialog = eintraege.find((e) => e.schluessel === offen);

  function hake(e: ListenEintrag, haken: Haken | null) {
    setVerweilt((alt) => (alt.has(e.schluessel) ? alt : new Map([...alt, [e.schluessel, e.haken !== null]])));
    window.clearTimeout(uhr.current);
    uhr.current = window.setTimeout(() => setVerweilt(new Map()), NACHLAUF_MS);
    aendere({ art: "haken", schluessel: e.schluessel, haken });
  }

  const zeile = (s: SichtEintrag) => (
    <PostenZeile
      key={s.eintrag.schluessel}
      sicht={s}
      geschaeft={geschaeft}
      geschaefte={geschaefte}
      darfSchreiben={darfSchreiben}
      onHaken={(haken) => hake(s.eintrag, haken)}
      onMehr={() => setOffen(s.eintrag.schluessel)}
    />
  );
  const abschnitt = (art: AbschnittArt, titel: string, hinweis?: string) =>
    sicht.abschnitte[art].length > 0 && (
      <section key={art} aria-label={titel}>
        <h2 className="mb-1.5 px-1 text-sm font-medium text-gedaempft">
          {titel} <span className="tabular-nums">({sicht.abschnitte[art].length})</span>
        </h2>
        {hinweis && <p className="mb-2 px-1 text-sm text-gedaempft">{hinweis}</p>}
        <Karte>
          <ul className="liste-spalten">{sicht.abschnitte[art].map(zeile)}</ul>
        </Karte>
      </section>
    );

  return (
    <div data-einkaufsliste className="einkauf-raster">
      <div className="flex min-w-0 flex-col gap-5">
        <Geschaefte eintraege={eintraege} geschaefte={geschaefte} gewaehlt={geschaeftId} darfSchreiben={darfSchreiben} />
        <Netzhinweis ausstehend={ausstehend} netz={netz} />
        {entwuerfe.map((e) => (
          <Link key={e.id} href={`/shopping/${encodeURIComponent(e.id)}`} className="flex min-h-13 items-center gap-3 rounded-xl border border-akzent/20 bg-akzent-weich px-4 py-2 text-sm font-medium text-akzent-weich-text">
            <PackageCheck className="size-5 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">
              Angefangener Einkauf{e.geschaeft && ` bei ${e.geschaeft.name}`}: {e.waren === 1 ? "1 Ware" : `${e.waren} Waren`} noch nicht eingebucht
            </span>
            <span className="shrink-0 underline underline-offset-4">Weiter</span>
          </Link>
        ))}
        {darfSchreiben && (
          <Ergaenzen
            beschriftung="Auf die Liste setzen"
            onTreffer={(t) =>
              void aufListeSetzen(t.schluessel)
                .then((ergebnis) => {
                  if (ergebnis.status === "fehler") zeigeFehler(ergebnis.meldung);
                  else zeigeRueckmeldung(`„${t.name}“ steht auf der Liste`);
                  return gleicheAb();
                })
                .catch(() => zeigeFehler(OHNE_NETZ))
            }
            onText={(text) => aendere({ art: "frei", id: neueKennung(), text: text.slice(0, 200), geschaeftId: null })}
            textKnopf={(text) => (
              <>
                „{text}“ <span className="text-gedaempft">als freier Eintrag</span>
              </>
            )}
          />
        )}
        {sicht.offen === 0 && sicht.abschnitte.erledigt.length === 0 ? (
          <LeererZustand
            icon={ListChecks}
            titel={eintraege.length === 0 ? "Nichts einzukaufen" : `Nichts von ${geschaeft?.name ?? "hier"} nötig`}
            text={
              eintraege.length === 0
                ? "Was unter seinen Mindestbestand fällt, erscheint hier von selbst. Anderes lässt sich oben eintragen."
                : "Alles, was fehlt, gibt es nur in anderen Geschäften."
            }
            aktion={
              eintraege.length > 0 && (
                <Button variante="sekundaer" onClick={() => waehleGeschaeft(null)}>
                  Alles zeigen
                </Button>
              )
            }
          />
        ) : (
          <>
            {sicht.offen === 0 && (
              <p className="flex items-center gap-2 px-1 font-medium text-erfolg">
                <Check className="size-5" aria-hidden />
                Alles abgehakt
              </p>
            )}
            {geschaeft ? abschnitt("hier", `Nur bei ${geschaeft.name}`) : abschnitt("hier", "Zu kaufen")}
            {abschnitt("auch", "Auch in anderen Geschäften")}
            {abschnitt("frei", "Freie Einträge")}
            {abschnitt("ohne", "Kein Geschäft hinterlegt")}
            {sicht.woanders > 0 && (
              <Button variante="geist" className="-my-2 self-start whitespace-normal" onClick={() => waehleGeschaeft(null)}>
                <Store aria-hidden />
                {sicht.woanders} {sicht.woanders === 1 ? "weiteres gibt" : "weitere gibt"} es nur woanders
              </Button>
            )}
            {abschnitt("erledigt", "Abgehakt")}
          </>
        )}
        {darfSchreiben && <Einbuchen anzahl={abgehakt} geschaeft={geschaeft} />}
      </div>
      <aside className="min-w-0">{children}</aside>
      {imDialog && (
        <PostenDialog key={imDialog.schluessel} eintrag={imDialog} geschaeftId={geschaeftId} geschaefte={geschaefte} onHaken={(haken) => hake(imDialog, haken)} onSchliessen={() => setOffen(null)} />
      )}
    </div>
  );
}

/** Reihe der Geschäfte mit der Zahl offener Einträge. Ohne Geschäfte: gängige Namen zum Antippen. */
function Geschaefte({ eintraege, geschaefte, gewaehlt, darfSchreiben }: { eintraege: ListenEintrag[]; geschaefte: GeschaeftName[]; gewaehlt: string | null; darfSchreiben: boolean }) {
  const [laeuft, starte] = useTransition();
  const lege = (name: string) =>
    starte(async () => {
      const ergebnis = await geschaeftAnlegenSchnell(name).catch(() => null);
      if (ergebnis?.status !== "ok") zeigeFehler(ergebnis?.meldung ?? OHNE_NETZ);
      await gleicheAb();
    });
  const chip = "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors";
  if (geschaefte.length === 0) {
    return darfSchreiben ? (
      <section className="hinweisbreite rounded-xl border border-dashed border-rand-stark p-4">
        <h2 className="font-medium">In welchen Geschäften wird eingekauft?</h2>
        <p className="mt-0.5 text-sm text-gedaempft">Dann zeigt die Liste je Geschäft, was es dort gibt. Andere Namen und die Reihenfolge stehen unter <Link href="/settings/lists" className="text-akzent underline underline-offset-4">Einstellungen, Listen</Link>.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {GAENGIGE.map((name) => (
            <button key={name} type="button" disabled={laeuft} onClick={() => lege(name)} className={cn(chip, "border-rand-stark bg-flaeche hover:bg-flaeche-2 disabled:opacity-60")}>
              {name}
            </button>
          ))}
        </div>
      </section>
    ) : null;
  }
  const knopf = (id: string | null, name: string) => {
    const an = id === gewaehlt;
    return (
      <button
        key={id ?? ""}
        type="button"
        aria-pressed={an}
        onClick={() => waehleGeschaeft(id)}
        className={cn(chip, an ? "border-akzent bg-akzent text-akzent-text" : "border-rand-stark bg-flaeche hover:bg-flaeche-2")}
      >
        {name}
        <span className={cn("tabular-nums", !an && "text-gedaempft")}>{sichtFuer(eintraege, id).offen}</span>
      </button>
    );
  };
  return (
    <div role="group" aria-label="Geschäft" className="flex flex-wrap gap-2">
      {geschaefte.map((g) => knopf(g.id, g.name))}
      {knopf(null, "Alles")}
    </div>
  );
}

function Netzhinweis({ ausstehend, netz }: { ausstehend: number; netz: string }) {
  if (netz === "abgemeldet" || netz === "verboten") {
    return (
      <Meldung>
        {ausstehend > 0 && `${ausstehend === 1 ? "1 Änderung ist" : `${ausstehend} Änderungen sind`} noch nicht gesendet. `}
        {netz === "verboten" ? "Abhaken ist erst ab der Rolle Bearbeiter möglich." : <>Die Anmeldung ist abgelaufen. <Link href="/login" className="underline underline-offset-4">Neu anmelden</Link>, dann wird es nachgeholt.</>}
      </Meldung>
    );
  }
  if (netz === "ok") return null;
  return (
    <p role="status" className="sticky top-16 z-20 flex items-start gap-2.5 rounded-lg bg-warnung-weich px-3.5 py-2.5 text-sm font-medium text-warnung lg:top-4">
      <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden />
      {ausstehend > 0
        ? `Keine Verbindung. ${ausstehend === 1 ? "1 Änderung ist" : `${ausstehend} Änderungen sind`} hier gespeichert und ${ausstehend === 1 ? "wird" : "werden"} von selbst gesendet.`
        : "Keine Verbindung. Abhaken geht trotzdem."}
    </p>
  );
}

function PostenZeile({ sicht: { eintrag: e, sorten, auchBei }, geschaeft, geschaefte, darfSchreiben, onHaken, onMehr }: {
  sicht: SichtEintrag;
  geschaeft: GeschaeftName | null;
  geschaefte: GeschaeftName[];
  darfSchreiben: boolean;
  onHaken: (haken: Haken | null) => void;
  onMehr: () => void;
}) {
  const an = e.haken !== null;
  const gewaehlt = e.sorten.find((s) => s.id === e.haken?.sorteId);
  const menge = e.haken?.menge ?? e.soll;
  const einheit = (gewaehlt ?? e).einheit;
  const name = (id: string) => geschaefte.find((g) => g.id === id)?.name ?? "";
  const zuWaehlen = e.art === "gruppe" && !an && sorten.length > 1 && darfSchreiben;
  const angaben = [
    e.art === "gruppe" && !zuWaehlen && (an ? gewaehlt?.name : sorten.map((s) => s.name).join(" oder ")),
    !an && e.bedarf && `${zeigeMenge(e.bedarf.bestand, null)} von ${zeigeMenge(e.bedarf.mindestbestand, null)} da`,
    auchBei.length > 0 && !an && `${geschaeft ? "auch bei" : "bei"} ${auchBei.map(name).join(", ")}`,
  ].filter(Boolean);
  const ohneGeschaeft = geschaefteVon(e).length === 0 && e.art === "gegenstand" && !an && darfSchreiben && geschaefte.length > 0;
  const inhalt = (
    <>
      <span aria-hidden className={cn("flex size-7 shrink-0 items-center justify-center rounded-md border-2 transition-colors", an ? "border-erfolg bg-erfolg text-flaeche" : "border-feldrand bg-flaeche", !darfSchreiben && !an && "opacity-50")}>
        {an && <Check className="size-5" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block font-medium break-words", an && "text-gedaempft line-through")}>{e.name}</span>
        {angaben.length > 0 && <span className="block text-sm break-words text-gedaempft">{angaben.join(" · ")}</span>}
      </span>
      {menge && <span className={cn("shrink-0 text-right font-medium tabular-nums", an && "text-gedaempft")}>{zeigeMenge(menge, einheit)}</span>}
    </>
  );
  const flaeche = "flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left";
  if (!darfSchreiben) return <li className={cn(flaeche, "pr-4")}>{inhalt}</li>;
  return (
    <li className="flex flex-col">
      <div className="flex flex-1 items-center">
        <button type="button" role="checkbox" aria-checked={an} aria-label={`${e.name}${menge ? `, ${zeigeMenge(menge, einheit)}` : ""}`} onClick={() => onHaken(an ? null : neuerHaken(e, geschaeft?.id ?? null))} className={cn(flaeche, "active:bg-flaeche-2 lg:hover:bg-flaeche-2")}>
          {inhalt}
        </button>
        <Button variante="geist" className="h-16! w-11 px-0" aria-label={`${e.name}: Menge und mehr`} title="Menge und mehr" onClick={onMehr}>
          <MoreVertical aria-hidden />
        </Button>
      </div>
      {zuWaehlen && (
        <div role="group" aria-label={`Sorte von ${e.name}`} className="flex flex-wrap gap-2 pr-4 pb-3 pl-14">
          {sorten.slice(0, SORTEN_KNOEPFE).map((s) => (
            <button key={s.id} type="button" onClick={() => onHaken(neuerHaken(e, geschaeft?.id ?? null, s.id))} className="min-h-11 max-w-full rounded-lg border border-rand-stark px-3 text-left text-sm font-medium break-words hover:bg-flaeche-2">
              {s.name}
            </button>
          ))}
          {sorten.length > SORTEN_KNOEPFE && (
            <Button variante="geist" onClick={onMehr}>
              {sorten.length - SORTEN_KNOEPFE} weitere
            </Button>
          )}
        </div>
      )}
      {ohneGeschaeft && <GeschaeftNachtragen eintrag={e} geschaeft={geschaeft} geschaefte={geschaefte} />}
    </li>
  );
}

/** „Gibt es hier“ mit einer Berührung, sonst Auswahl mehrerer Geschäfte. */
function GeschaeftNachtragen({ eintrag, geschaeft, geschaefte }: { eintrag: ListenEintrag; geschaeft: GeschaeftName | null; geschaefte: GeschaeftName[] }) {
  const [werte, setWerte] = useState<string[]>([]);
  const [laeuft, starte] = useTransition();
  const speichereGeschaefte = (ids: string[]) =>
    starte(async () => {
      const ergebnis = await geschaefteSetzen(eintrag.id, ids).catch(() => null);
      if (ergebnis?.status === "ok") zeigeRueckmeldung(`„${eintrag.name}“ gibt es bei ${geschaefte.filter((g) => ids.includes(g.id)).map((g) => g.name).join(", ")}`);
      else {
        setWerte([]);
        zeigeFehler(ergebnis?.status === "fehler" ? ergebnis.meldung : OHNE_NETZ);
      }
      await gleicheAb();
    });
  const klasse = "min-h-11 rounded-lg px-3 text-left text-sm font-medium text-akzent hover:bg-flaeche-2 disabled:opacity-60";
  return (
    <div className="-mt-2 flex flex-wrap gap-x-1 pr-4 pb-1.5 pl-11">
      {geschaeft && (
        <button type="button" disabled={laeuft} onClick={() => speichereGeschaefte([geschaeft.id])} className={klasse}>
          Gibt es bei {geschaeft.name}
        </button>
      )}
      <GeschaefteWahl
        disabled={laeuft}
        optionen={geschaefte.map((g) => ({ wert: g.id, text: g.name }))}
        werte={werte}
        onWerte={setWerte}
        onSchliessen={() => werte.length > 0 && speichereGeschaefte(werte)}
        knopf={{ inhalt: geschaeft ? "Woanders" : "Geschäft hinterlegen", className: klasse }}
      />
    </div>
  );
}

/** Fester Knopf am unteren Rand. Einbuchen braucht Netz und erst, dass alles Ausstehende angekommen ist. */
function Einbuchen({ anzahl, geschaeft }: { anzahl: number; geschaeft: GeschaeftName | null }) {
  const router = useRouter();
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  function los() {
    starte(async () => {
      if (anzahlAusstehend() > 0) await gleicheAb();
      if (anzahlAusstehend() > 0) {
        setFehler("Vor dem Einbuchen müssen erst alle Haken gesendet sein, und dafür fehlt gerade die Verbindung. Sie sind hier gespeichert; einbuchen geht auch später zu Hause.");
        return;
      }
      const ergebnis = await einkaufStarten(geschaeft?.id ?? null, geschaeft === null).catch(() => null);
      if (!ergebnis) setFehler("Einbuchen braucht eine Verbindung. Es geht auch später zu Hause.");
      else if (ergebnis.status === "fehler") setFehler(ergebnis.meldung);
      else router.push(`/shopping/${encodeURIComponent(ergebnis.wert.id)}`);
    });
  }
  return (
    <div className={cn("flex flex-col gap-2", anzahl > 0 && "sticky bottom-[calc(var(--leiste-unten)+var(--rand-unten)+0.75rem)] z-20 lg:bottom-6")}>
      {fehler && <Meldung className="shadow-lg">{fehler}</Meldung>}
      <Button variante={anzahl > 0 ? "primaer" : "sekundaer"} disabled={laeuft} onClick={los} className={cn("self-start max-sm:w-full", anzahl > 0 && "h-12 shadow-lg")}>
        <PackageCheck aria-hidden />
        {laeuft ? "Bitte warten …" : anzahl > 0 ? `Einkauf einbuchen (${anzahl})` : "Einkauf ohne Liste einbuchen"}
      </Button>
    </div>
  );
}
