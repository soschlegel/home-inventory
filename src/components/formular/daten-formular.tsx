"use client";

import { startTransition, useActionState, useEffect, useId, useRef, type ReactNode } from "react";
import { GeschaefteFeld, GruppenWahl } from "@/components/bestand/gruppen-wahl";
import { Auswahl } from "@/components/ui/auswahl";
import { Button, type ButtonVariante } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { FarbAuswahl } from "@/components/ui/farb-auswahl";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { SymbolAuswahl } from "@/components/ui/symbol-auswahl";
import { Textbereich } from "@/components/ui/textbereich";
import { cn } from "@/lib/cn";
import { useEingabeSchutz } from "./schutz-kontext";
import type { Aktion, AktionsErgebnis, FeldDefinition } from "./typen";

/** Eingabeelement zu einer Felddefinition. `verknuepfung` (id, aria-…, required) kommt vom Formularfeld. */
function Eingabe({ def, wert, ...verknuepfung }: { def: FeldDefinition; wert: string; id?: string }) {
  const gemeinsam = { ...verknuepfung, name: def.name, defaultValue: wert, placeholder: def.platzhalter };
  switch (def.typ) {
    case "textbereich":
      return <Textbereich rows={3} {...gemeinsam} />;
    case "auswahl":
      // Mit `key`: React übernimmt einen neuen Vorgabewert (nach einem Konflikt) bei <select> sonst nicht.
      return <Auswahl key={wert} optionen={def.optionen ?? []} leer={def.leer} {...verknuepfung} name={def.name} defaultValue={wert} />;
    case "gruppe":
      return <GruppenWahl key={wert} optionen={def.optionen ?? []} vorgabe={wert} {...verknuepfung} name={def.name} />;
    case "geschaefte":
      return <GeschaefteFeld key={wert} optionen={def.optionen ?? []} vorgabe={wert} {...verknuepfung} name={def.name} />;
    case "datum":
      return <Eingabefeld type="date" {...gemeinsam} />;
    case "euro":
      return <Eingabefeld inputMode="decimal" autoComplete="off" {...gemeinsam} placeholder={def.platzhalter ?? "0,00"} />;
    case "zahl":
      return <Eingabefeld inputMode="decimal" autoComplete="off" {...gemeinsam} />;
    case "email":
      return <Eingabefeld type="email" autoComplete="off" autoCapitalize="none" spellCheck={false} {...gemeinsam} />;
    default:
      return <Eingabefeld type="text" autoComplete="off" {...gemeinsam} />;
  }
}

/** Symbol- und Farbwahl: eine Gruppe aus Radioknöpfen, deshalb <fieldset> statt <label>. */
function Wahlgruppe({ def, wert, fehler }: { def: FeldDefinition; wert: string; fehler?: string }) {
  const Wahl = def.typ === "symbol" ? SymbolAuswahl : FarbAuswahl;
  return (
    <fieldset className="min-w-0 sm:col-span-2">
      <legend className="mb-1.5 text-sm font-medium">{def.beschriftung}</legend>
      <Wahl name={def.name} defaultValue={wert || undefined} />
      {def.hinweis && <p className="mt-1.5 text-xs text-gedaempft">{def.hinweis}</p>}
      {fehler && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-fehler">
          {fehler}
        </p>
      )}
    </fieldset>
  );
}

/** Felder aus Definitionen in zwei Spalten, am Handy untereinander. */
export function FormularFelder({ felder, werte = {}, feldFehler, basis }: { felder: FeldDefinition[]; werte?: Record<string, string>; feldFehler: Record<string, string>; basis: string }) {
  return (
    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
      {felder.map((def) =>
        def.typ === "symbol" || def.typ === "farbe" ? (
          <Wahlgruppe key={def.name} def={def} wert={werte[def.name] ?? ""} fehler={feldFehler[def.name]} />
        ) : (
          <Formularfeld
            key={def.name}
            id={`${basis}-${def.name}`}
            beschriftung={def.beschriftung}
            hinweis={def.hinweis}
            pflicht={def.pflicht}
            fehler={feldFehler[def.name]}
            className={cn("min-w-0", def.breit && "sm:col-span-2")}
          >
            <Eingabe def={def} wert={werte[def.name] ?? ""} />
          </Formularfeld>
        ),
      )}
    </div>
  );
}

export interface DatenFormularProps {
  aktion: Aktion;
  felder: FeldDefinition[];
  werte?: Record<string, string>;
  /** Weitere Werte ohne Feld, z. B. `id` und `baseVersion` */
  versteckt?: Record<string, string>;
  absenden?: string;
  absendenVariante?: ButtonVariante;
  /** Text über den Feldern, z. B. eine Rückfrage */
  vorspann?: ReactNode;
  onErfolg?: () => void;
  onAbbrechen?: () => void;
  /** Kurze Rückmeldung nach Erfolg */
  rueckmeldung?: string;
}

/**
 * Formular für eine Server Action: Felder aus Definitionen, Feldfehler am Feld, sonstige Fehler (Konflikt, Regel, Rechte)
 * als Meldung oben. Eingaben bleiben bei Fehlern erhalten. Bei einem Konflikt hat die Aktion die Seite neu geladen: Das
 * Formular trägt dann die neue Version, unveränderte Felder zeigen den neuen Stand.
 */
export function DatenFormular({
  aktion,
  felder,
  werte = {},
  versteckt = {},
  absenden = "Speichern",
  absendenVariante = "primaer",
  vorspann,
  onErfolg,
  onAbbrechen,
  rueckmeldung = "Gespeichert",
}: DatenFormularProps) {
  const schutz = useEingabeSchutz();
  const [zustand, ausloesen, laeuft] = useActionState<AktionsErgebnis, FormData>(
    async (vorher, daten) => {
      const ergebnis = await aktion(vorher, daten);
      // Schon beim Eintreffen, nicht in einem Effekt: Lädt die Seite dabei neu, gibt es dieses Formular womöglich nicht mehr.
      if (ergebnis.status === "ok") {
        schutz?.gespeichert();
        zeigeRueckmeldung(rueckmeldung);
      }
      return ergebnis;
    },
    { status: "start" },
  );
  const basis = useId();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (zustand.status === "ok") onErfolg?.();
    if (zustand.status === "fehler") {
      // Fehler sichtbar machen, auch wenn der Knopf am Ende eines langen Formulars lag.
      const feld = formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
      if (feld) feld.focus();
      else formRef.current?.querySelector("[role='alert']")?.scrollIntoView({ block: "nearest" });
    }
    // Nur auf ein neues Ergebnis reagieren.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zustand]);

  const feldFehler = zustand.status === "fehler" ? (zustand.feldFehler ?? {}) : {};

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const daten = new FormData(e.currentTarget);
        startTransition(() => ausloesen(daten));
      }}
      className="flex flex-col gap-5"
    >
      {zustand.status === "fehler" && <Meldung>{zustand.meldung}</Meldung>}
      {vorspann}
      {Object.entries(versteckt).map(([name, wert]) => (
        <input key={name} type="hidden" name={name} value={wert} />
      ))}
      {felder.length > 0 && (
        <FormularFelder felder={felder} werte={werte} feldFehler={feldFehler} basis={basis} />
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {onAbbrechen && (
          <Button variante="sekundaer" onClick={onAbbrechen} disabled={laeuft}>
            Abbrechen
          </Button>
        )}
        <Button type="submit" variante={absendenVariante} disabled={laeuft}>
          {laeuft ? "Bitte warten …" : absenden}
        </Button>
      </div>
    </form>
  );
}
