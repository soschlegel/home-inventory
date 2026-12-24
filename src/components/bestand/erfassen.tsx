"use client";

// Schnellerfassung: Name, Menge, Ort; alles andere eingeklappt. „Speichern und nächster“ behält den Ort.

import { ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { erfassen } from "@/app/(app)/items/aktionen";
import { FotoWahl } from "@/components/anhaenge/foto-wahl";
import { mitBildern, Vorschaubild } from "@/components/anhaenge/vorschaubild";
import { FormularFelder } from "@/components/formular/daten-formular";
import { EingabeSchutz } from "@/components/formular/eingabe-schutz";
import { useEingabeSchutz } from "@/components/formular/schutz-kontext";
import type { FeldDefinition } from "@/components/formular/typen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { useAbruf } from "@/lib/abruf";
import { VORWARN_TAGE } from "@/lib/datum";
import { ladeHoch } from "@/lib/hochladen";
import { merkeOrt, useLetzteOrte } from "@/lib/letzte-orte";
import { zeigeMenge } from "@/lib/menge";
import { findeOrt } from "@/lib/ort";
import type { GegenstandKurz } from "@/server/dienste/intern/bestand";
import { EXEMPLAR_FELDER } from "./exemplar-felder";
import { MengenFeld } from "./mengen-feld";
import { OrtPfad } from "./ort-anzeige";
import { OrtFeld } from "./ort-feld";
import { useOrte } from "./orte-kontext";

interface Vorhanden {
  id: string;
  name: string;
  einheit: string;
}

export interface ErfassenProps {
  name: string;
  /** Ortsschlüssel aus der Adresse; ohne ihn gilt der zuletzt benutzte */
  ort: string | null;
  /** Ein weiteres Exemplar hiervon statt eines neuen Gegenstands */
  vorhanden: Vorhanden | null;
  einheiten: { id: string; name: string }[];
  gruppen: { id: string; name: string }[];
  geschaefte: { id: string; name: string }[];
}

export function Erfassen(props: ErfassenProps) {
  return (
    <EingabeSchutz>
      <Karte className="p-5">
        <Formular {...props} />
      </Karte>
    </EingabeSchutz>
  );
}

function Formular({ name: nameVorgabe, ort: ortVorgabe, vorhanden: vorgabe, einheiten, gruppen, geschaefte }: ErfassenProps) {
  const router = useRouter();
  const schutz = useEingabeSchutz();
  const daten = useOrte();
  const [name, setName] = useState(nameVorgabe);
  const [vorhanden, setVorhanden] = useState(vorgabe);
  const [menge, setMenge] = useState("1");
  const [einheitId, setEinheitId] = useState(einheiten[0]?.id ?? "");
  const [gewaehlterOrt, setGewaehlterOrt] = useState(ortVorgabe);
  const letzter = useLetzteOrte((s) => findeOrt(daten, s) !== null)[0] ?? "";
  const ort = gewaehlterOrt ?? letzter;
  const [fotos, setFotos] = useState<File[]>([]);
  const [mehr, setMehr] = useState(false);
  /** Zählt die Durchgänge: Ein neuer leert die eingeklappten Felder. */
  const [runde, setRunde] = useState(0);
  const [fehler, setFehler] = useState<{ meldung: string; felder: Record<string, string> } | null>(null);
  const [laeuft, starte] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const basis = useId();
  const aehnlich = useAbruf<GegenstandKurz[]>("/api/internal/similar", vorhanden ? "" : name);
  const vorschlaege = name.trim() ? (aehnlich.ergebnis ?? []) : [];
  const feldFehler = fehler?.felder ?? {};

  const weitere: FeldDefinition[] = vorhanden
    ? [...EXEMPLAR_FELDER, { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true }]
    : [
        { name: "beschreibung", beschriftung: "Beschreibung", breit: true },
        ...EXEMPLAR_FELDER,
        { name: "gruppeId", beschriftung: "Artikelgruppe", typ: "gruppe", hinweis: "Sorten, die sich gegenseitig ersetzen; ihr Bestand zählt zusammen.", optionen: gruppen.map((g) => ({ wert: g.id, text: g.name })) },
        { name: "mindestbestand", beschriftung: "Mindestbestand", typ: "zahl", hinweis: "Darunter erscheint es auf der Einkaufsliste." },
        { name: "geschaeftIds", beschriftung: "Gibt es bei", typ: "geschaefte", optionen: geschaefte.map((g) => ({ wert: g.id, text: g.name })) },
        { name: "ablaufVorwarnTage", beschriftung: "Vor Ablauf warnen (Tage)", typ: "zahl", platzhalter: String(VORWARN_TAGE) },
        { name: "barcode", beschriftung: "Barcode" },
        { name: "link", beschriftung: "Link", platzhalter: "https://…", breit: true },
        { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
      ];

  function speichere(weiter: boolean) {
    if (laeuft || !form.current) return;
    const eingabe = new FormData(form.current);
    eingabe.set("ort", ort);
    if (vorhanden) eingabe.set("gegenstandId", vorhanden.id);
    starte(async () => {
      const ergebnis = await erfassen(eingabe);
      if (ergebnis.status === "fehler") {
        const felder = ergebnis.feldFehler ?? {};
        setFehler({ meldung: ergebnis.meldung, felder });
        if (weitere.some((f) => felder[f.name])) setMehr(true);
        window.setTimeout(() => {
          const feld = form.current?.querySelector<HTMLElement>("[aria-invalid='true']");
          if (feld) feld.focus();
          else form.current?.querySelector("[role='alert']")?.scrollIntoView({ block: "nearest" });
        });
        return;
      }
      schutz?.gespeichert();
      merkeOrt(ort);
      // Läuft im Hintergrund weiter, auch über den Seitenwechsel hinweg.
      ladeHoch(ergebnis.wert.anhangOrt, vorhanden?.name ?? name.trim(), fotos);
      const ortName = findeOrt(daten, ort)?.pfad.at(-1);
      zeigeRueckmeldung(`„${vorhanden?.name ?? name.trim()}“ erfasst${ortName ? `: ${ortName}` : ""}`);
      if (!weiter) {
        router.push(`/items/${encodeURIComponent(ergebnis.wert.id)}`);
        return;
      }
      setFehler(null);
      setFotos([]);
      setGewaehlterOrt(ort);
      setName("");
      setVorhanden(null);
      setMenge("1");
      setEinheitId(einheiten[0]?.id ?? "");
      setMehr(false);
      setRunde(runde + 1);
      window.setTimeout(() => {
        window.scrollTo(0, 0);
        form.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
      });
    });
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        speichere(false);
      }}
      className="flex flex-col gap-5"
    >
      {fehler && <Meldung>{fehler.meldung}</Meldung>}
      {vorhanden ? (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-flaeche-2 py-2 pr-2 pl-4">
          <div className="min-w-0">
            <p className="text-xs text-gedaempft">Weiteres Exemplar von</p>
            <p className="font-medium break-words">{vorhanden.name}</p>
          </div>
          <Button variante="geist" groesse="icon" aria-label="Doch etwas Neues erfassen" title="Doch etwas Neues erfassen" onClick={() => setVorhanden(null)}>
            <X aria-hidden />
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Formularfeld id={`${basis}-name`} beschriftung="Name" pflicht fehler={feldFehler.name}>
            <Eingabefeld name="name" autoFocus autoComplete="off" enterKeyHint="done" placeholder="z. B. Bohrmaschine" value={name} onChange={(e) => setName(e.target.value)} />
          </Formularfeld>
          {vorschlaege.length > 0 && (
            <section aria-label="Schon vorhanden" className="rounded-lg border border-rand">
              <h2 className="px-3 pt-2 text-xs font-medium text-gedaempft">Schon vorhanden? Dann als weiteres Exemplar erfassen:</h2>
              <ul className="p-1">
                {vorschlaege.map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setVorhanden({ id: g.id, name: g.name, einheit: g.einheit.name });
                        setFehler(null);
                      }}
                      className="flex min-h-12 w-full min-w-0 items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left hover:bg-flaeche-2"
                    >
                      {mitBildern(vorschlaege) && <Vorschaubild id={g.bild} />}
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 font-medium break-words">{g.name}</span>
                        {g.orte[0] ? <OrtPfad ort={g.orte[0].ort} className="text-sm" /> : <span className="text-sm text-gedaempft">Nichts mehr da</span>}
                      </span>
                      <span className="shrink-0 text-sm tabular-nums">{zeigeMenge(g.bestand, g.einheit)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-5">
        <Formularfeld id={`${basis}-menge`} beschriftung="Menge" pflicht fehler={feldFehler.menge}>
          <MengenFeld name="menge" wert={menge} onWert={setMenge} />
        </Formularfeld>
        {vorhanden ? (
          <span className="flex h-11 items-center self-end text-gedaempft">{vorhanden.einheit}</span>
        ) : (
          <Formularfeld id={`${basis}-einheit`} beschriftung="Einheit" fehler={feldFehler.einheitId} className="min-w-36 flex-1">
            <Auswahl name="einheitId" value={einheitId} onChange={(e) => setEinheitId(e.target.value)} optionen={einheiten.map((e) => ({ wert: e.id, text: e.name }))} />
          </Formularfeld>
        )}
      </div>
      <OrtFeld wert={ort} onWahl={setGewaehlterOrt} fehler={feldFehler.ort} />
      <FotoWahl
        dateien={fotos}
        onDateien={(d) => {
          setFotos(d);
          if (d.length > 0) schutz?.geaendert();
        }}
      />
      <details open={mehr} onToggle={(e) => setMehr(e.currentTarget.open)} className="group">
        <summary className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg pr-3 pl-1 text-sm font-medium text-akzent">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
          Weitere Angaben
        </summary>
        <div className="pt-3">
          <FormularFelder key={`${runde}-${vorhanden?.id ?? ""}`} felder={weitere} feldFehler={feldFehler} basis={basis} />
        </div>
      </details>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variante="sekundaer" disabled={laeuft} onClick={() => speichere(true)}>
          Speichern und nächster
        </Button>
        <Button type="submit" disabled={laeuft}>
          {laeuft ? "Bitte warten …" : "Speichern"}
        </Button>
      </div>
      {vorgabe && (
        <Link href={`/items/${encodeURIComponent(vorgabe.id)}`} className="inline-flex min-h-11 items-center self-start text-sm font-medium text-akzent underline-offset-4 hover:underline">
          Zurück zu „{vorgabe.name}“
        </Link>
      )}
    </form>
  );
}
