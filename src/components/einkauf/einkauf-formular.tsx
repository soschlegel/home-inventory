"use client";

// Einkauf einbuchen: Geschäft, Datum und Waren mit Menge und Ort. Jede Änderung wird gleich im Entwurf gespeichert, das Einbuchen
// lässt sich also unterbrechen und später fortsetzen.

import { CalendarPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { einkaufBuchen, einkaufSpeichern, einkaufStarten, einkaufVerwerfen, einkaufZuruecknehmen, wareAnlegen, warePruefen } from "@/app/(app)/shopping/aktionen";
import { GruppenWahl } from "@/components/bestand/gruppen-wahl";
import { MengenFeld } from "@/components/bestand/mengen-feld";
import { OrtFeld } from "@/components/bestand/ort-feld";
import type { WertErgebnis } from "@/components/formular/typen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { zeigeFehler, zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import type { GeschaeftName } from "@/lib/einkauf";
import { neueKennung } from "@/lib/einkauf-warteschlange";
import { merkeOrt } from "@/lib/letzte-orte";
import { einheitZu, leseMenge, mengeFuerEingabe, vergleiche } from "@/lib/menge";
import type { EinkaufDetail, EinkaufZeile } from "@/server/dienste/einkaeufe";
import { Ergaenzen } from "./ergaenzen";

const SPEICHERN_NACH_MS = 800;
const KEINE_VERBINDUNG = "Keine Verbindung. Bitte noch einmal versuchen; doppelt eingebucht wird dabei nichts.";

interface Zeile extends Omit<EinkaufZeile, "menge" | "ablaufAm" | "problem"> {
  schluessel: string;
  /** wie eingetippt */
  menge: string;
  ablaufAm: string;
}

const alsZeile = (z: EinkaufZeile): Zeile => ({ ...z, schluessel: neueKennung(), menge: z.menge ? mengeFuerEingabe(z.menge) : "", ablaufAm: z.ablaufAm ?? "" });
/** Ware wird eingebucht, anderes nur als erledigt vermerkt. */
const istWare = (z: Zeile) => z.gegenstand !== null || z.postenArt === "gruppe";

export interface EinkaufFormularProps {
  einkauf: EinkaufDetail;
  geschaefte: GeschaeftName[];
  einheiten: { id: string; name: string }[];
  gruppen: { id: string; name: string }[];
}

/**
 * Kennt der Server einen neueren Stand als dieses Formular (über die Liste kam etwas dazu, oder jemand anderes hat gespeichert),
 * fängt es damit neu an. Eigenes Zwischenspeichern zählt nicht als neu.
 */
export function EinkaufFormular({ einkauf, ...rest }: EinkaufFormularProps) {
  const router = useRouter();
  const [basis, setBasis] = useState(einkauf);
  const [version, setVersion] = useState(einkauf.version);
  if (einkauf.version > version) {
    setBasis(einkauf);
    setVersion(einkauf.version);
  }
  // „Zurück“ im Browser zeigt sonst den Stand vom ersten Öffnen.
  useEffect(() => router.refresh(), [router]);
  return <Formular key={basis.version} einkauf={basis} {...rest} onVersion={setVersion} />;
}

function Formular({ einkauf, geschaefte, einheiten, gruppen, onVersion }: EinkaufFormularProps & { onVersion: (version: number) => void }) {
  const router = useRouter();
  const [zeilen, setZeilen] = useState<Zeile[]>(() => einkauf.zeilen.map((z, i) => ({ ...alsZeile(z), schluessel: String(i) })));
  const [geschaeftId, setGeschaeftId] = useState(einkauf.geschaeft?.id ?? "");
  const [datum, setDatum] = useState(einkauf.datum);
  const [neu, setNeu] = useState<{ name: string; ersetzt?: string } | null>(null);
  const [fehler, setFehler] = useState<{ meldung: string; felder: Record<string, string> } | null>(null);
  const [laeuft, starte] = useTransition();
  const basis = useId();

  // Zwischenspeichern: eine Anfrage nach der anderen, jede mit dem Stand der vorigen.
  const version = useRef(einkauf.version);
  const kette = useRef<Promise<string | null>>(Promise.resolve(null));
  const gesichert = useRef<string | null>(null);
  const eingabe = {
    geschaeftId,
    datum,
    zeilen: zeilen.map((z) => ({ text: z.text, gegenstandId: z.gegenstand?.id ?? "", menge: leseMenge(z.menge) ?? "", ort: z.ort, ablaufAm: z.ablaufAm, postenId: z.postenId })),
  };
  // Eine halb getippte Menge „0“ speichert der Entwurf als leer.
  const inhalt = JSON.stringify({ ...eingabe, zeilen: eingabe.zeilen.map((z) => (z.menge === "0" ? { ...z, menge: "" } : z)) });
  const fertig = useRef(false);

  useEffect(() => {
    gesichert.current ??= inhalt;
    if (gesichert.current === inhalt) return;
    const uhr = window.setTimeout(() => {
      kette.current = kette.current.then(async () => {
        if (fertig.current || gesichert.current === inhalt) return null;
        const ergebnis = await einkaufSpeichern(einkauf.id, version.current, JSON.parse(inhalt)).catch(() => null);
        if (!ergebnis) return KEINE_VERBINDUNG;
        if (ergebnis.status === "fehler") {
          setFehler({ meldung: ergebnis.meldung, felder: {} });
          return ergebnis.meldung;
        }
        version.current = ergebnis.wert.version;
        onVersion(version.current);
        gesichert.current = inhalt;
        return null;
      });
    }, SPEICHERN_NACH_MS);
    return () => window.clearTimeout(uhr);
  }, [inhalt, einkauf.id, onVersion]);

  const aendere = (schluessel: string, mehr: Partial<Zeile>) => {
    setFehler(null);
    setZeilen((alt) => alt.map((z) => (z.schluessel === schluessel ? { ...z, ...mehr } : z)));
  };
  const entferne = (z: Zeile) => {
    setFehler(null);
    const stelle = zeilen.indexOf(z);
    setZeilen(zeilen.filter((x) => x !== z));
    zeigeRueckmeldung(`„${z.text}“ entfernt`, { text: "Rückgängig", ausfuehren: () => setZeilen((alt) => alt.toSpliced(stelle, 0, z)) });
  };

  /** Fügt eine geprüfte Zeile an oder setzt sie an die Stelle eines freien Eintrags. */
  function uebernimm(ergebnis: WertErgebnis<EinkaufZeile> | null, ersetzt?: string): boolean {
    if (ergebnis?.status !== "ok") {
      if (!ergebnis) zeigeFehler("Keine Verbindung. Bitte noch einmal versuchen.");
      return false;
    }
    const zeile = alsZeile(ergebnis.wert);
    setFehler(null);
    setZeilen((alt) => (ersetzt ? alt.map((z) => (z.schluessel === ersetzt ? { ...zeile, postenId: z.postenId, postenArt: z.postenArt } : z)) : [zeile, ...alt]));
    return true;
  }

  function buche() {
    if (laeuft) return;
    starte(async () => {
      await kette.current;
      const ergebnis = await einkaufBuchen(einkauf.id, version.current, eingabe).catch(() => null);
      if (!ergebnis) {
        setFehler({ meldung: KEINE_VERBINDUNG, felder: {} });
        return;
      }
      if (ergebnis.status === "fehler") {
        setFehler({ meldung: ergebnis.meldung, felder: ergebnis.feldFehler ?? {} });
        window.setTimeout(() => (document.querySelector<HTMLElement>("[data-einkauf] [aria-invalid='true']") ?? document.querySelector<HTMLElement>("[data-einkauf] [role='alert']"))?.scrollIntoView({ block: "center" }));
        return;
      }
      fertig.current = true;
      for (const ort of new Set(zeilen.filter((z) => z.gegenstand).map((z) => z.ort))) merkeOrt(ort);
      const { id, waren } = ergebnis.wert;
      zeigeRueckmeldung(waren === 0 ? "Erledigt" : `${waren === 1 ? "1 Ware" : `${waren} Waren`} eingebucht`, {
        text: "Zurücknehmen",
        ausfuehren: async () => {
          const zurueck = await einkaufZuruecknehmen(id).catch(() => null);
          if (zurueck?.status === "ok") zeigeRueckmeldung("Einkauf zurückgenommen");
          else zeigeFehler(zurueck?.status === "fehler" ? zurueck.meldung : "Keine Verbindung. Bitte noch einmal versuchen.");
        },
      });
      router.push("/shopping");
    });
  }

  const waren = zeilen.filter(istWare);
  const nurErledigt = zeilen.filter((z) => !istWare(z));
  const anderswo = [...new Set(einkauf.anderswoAbgehakt)];
  const feldFehler = (z: Zeile, feld: string) => fehler?.felder[`zeilen.${zeilen.indexOf(z)}.${feld}`];
  return (
    <div data-einkauf className="flex flex-col gap-6">
      {fehler && <Meldung>{fehler.meldung}</Meldung>}
      <div className="flex flex-wrap gap-4">
        <Formularfeld id={`${basis}-geschaeft`} beschriftung="Geschäft" className="min-w-40 flex-1">
          <Auswahl leer="Ohne Angabe" value={geschaeftId} onChange={(e) => setGeschaeftId(e.target.value)} optionen={geschaefte.map((g) => ({ wert: g.id, text: g.name }))} />
        </Formularfeld>
        <Formularfeld id={`${basis}-datum`} beschriftung="Datum" className="min-w-40 flex-1">
          <Eingabefeld type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
        </Formularfeld>
      </div>
      <Ergaenzen
        beschriftung="Weitere Ware ergänzen"
        nurGegenstaende
        onTreffer={(t) => starte(async () => void uebernimm(await warePruefen(t.schluessel.slice("gegenstand:".length)).catch(() => null)))}
        onText={(name) => setNeu({ name })}
        textKnopf={(text) => (
          <>
            „{text}“ <span className="text-gedaempft">als neuen Gegenstand anlegen</span>
          </>
        )}
      />
      {anderswo.length > 0 && (
        <Button
          variante="sekundaer"
          className="h-auto min-h-11 self-start text-left whitespace-normal"
          disabled={laeuft}
          onClick={() =>
            starte(async () => {
              await kette.current;
              const ergebnis = await einkaufStarten(einkauf.geschaeft?.id ?? null, true).catch(() => null);
              if (ergebnis?.status !== "ok") zeigeFehler(ergebnis?.meldung ?? "Keine Verbindung. Bitte noch einmal versuchen.");
              else {
                fertig.current = true;
                router.refresh();
              }
            })
          }
        >
          Auch {einkauf.anderswoAbgehakt.length} bei {anderswo.join(", ")} {einkauf.anderswoAbgehakt.length === 1 ? "Abgehaktes" : "Abgehakte"} übernehmen
        </Button>
      )}
      <section aria-label="Waren">
        <h2 className="mb-1.5 px-1 text-sm font-medium text-gedaempft">Kommt in den Bestand ({waren.length})</h2>
        {waren.length === 0 ? (
          <p className="rounded-xl border border-dashed border-rand-stark px-5 py-6 text-sm text-gedaempft">Noch keine Ware. Oben lässt sich suchen und ergänzen.</p>
        ) : (
          <Karte>
            <ul className="divide-y divide-rand">
              {waren.map((z) => (
                <WarenZeile key={z.schluessel} z={z} mengenFehler={feldFehler(z, "menge")} sortenFehler={feldFehler(z, "gegenstandId")} onAendern={(mehr) => aendere(z.schluessel, mehr)} onEntfernen={() => entferne(z)} />
              ))}
            </ul>
          </Karte>
        )}
      </section>
      {nurErledigt.length > 0 && (
        <section aria-label="Freie Einträge">
          <h2 className="mb-1.5 px-1 text-sm font-medium text-gedaempft">Nur erledigt, nicht eingebucht ({nurErledigt.length})</h2>
          <Karte>
            <ul className="divide-y divide-rand">
              {nurErledigt.map((z) => (
                <li key={z.schluessel} className="flex min-h-13 flex-wrap items-center gap-x-2 py-1 pr-2 pl-4">
                  <span className="min-w-0 flex-1 py-1 font-medium break-words">{z.text}</span>
                  <Button variante="geist" groesse="klein" onClick={() => setNeu({ name: z.text, ersetzt: z.schluessel })}>
                    Als Gegenstand
                  </Button>
                  <Entfernen name={z.text} onKlick={() => entferne(z)} />
                </li>
              ))}
            </ul>
          </Karte>
        </section>
      )}
      <div className="sticky bottom-[calc(var(--leiste-unten)+var(--rand-unten)+0.75rem)] z-20 flex flex-wrap-reverse justify-between gap-2 lg:bottom-6">
        <Verwerfen id={einkauf.id} vorher={() => (fertig.current = true)} />
        <Button disabled={laeuft || zeilen.length === 0} onClick={buche} className="h-12 grow shadow-lg sm:grow-0">
          {laeuft ? "Bitte warten …" : waren.length > 0 ? `${waren.length === 1 ? "1 Ware" : `${waren.length} Waren`} einbuchen` : "Als erledigt vermerken"}
        </Button>
      </div>
      {neu && <NeueWare vorgabe={neu.name} geschaeftId={geschaeftId} einheiten={einheiten} gruppen={gruppen} onFertig={(ergebnis) => uebernimm(ergebnis, neu.ersetzt)} onSchliessen={() => setNeu(null)} />}
    </div>
  );
}

function Entfernen({ name, onKlick }: { name: string; onKlick: () => void }) {
  return (
    <Button variante="geist" groesse="icon" aria-label={`„${name}“ entfernen`} title="Entfernen" onClick={onKlick}>
      <X aria-hidden />
    </Button>
  );
}

function WarenZeile({ z, mengenFehler, sortenFehler, onAendern, onEntfernen }: { z: Zeile; mengenFehler?: string; sortenFehler?: string; onAendern: (mehr: Partial<Zeile>) => void; onEntfernen: () => void }) {
  const [mitAblauf, setMitAblauf] = useState(z.ablaufAm !== "");
  const gelesen = leseMenge(z.menge);
  const einheit = z.gegenstand?.einheit ?? z.sorten[0]?.einheit;
  return (
    <li className="@container py-3 pr-2 pl-4">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 font-medium break-words">{z.gegenstand?.name ?? z.text}</span>
        <Entfernen name={z.gegenstand?.name ?? z.text} onKlick={onEntfernen} />
      </div>
      <div className="mt-1 grid gap-x-4 gap-y-2 pr-2 @2xl:grid-cols-[auto_minmax(0,1fr)_11rem]">
        {z.sorten.length > 1 || (!z.gegenstand && z.postenArt === "gruppe") ? (
          <div className="@2xl:col-span-3">
            <Auswahl
              aria-label={`Sorte von ${z.text}`}
              aria-invalid={sortenFehler ? true : undefined}
              leer={z.gegenstand ? undefined : "Sorte wählen"}
              value={z.gegenstand?.id ?? ""}
              onChange={(e) => {
                const sorte = z.sorten.find((s) => s.id === e.target.value);
                if (sorte) onAendern({ gegenstand: sorte, text: sorte.name });
              }}
              optionen={z.sorten.map((s) => ({ wert: s.id, text: s.name }))}
            />
            <FeldFehler text={sortenFehler} />
          </div>
        ) : null}
        <div>
          <div className="flex items-center gap-2">
            <MengenFeld aria-label={`Menge ${z.text}`} aria-invalid={mengenFehler ? true : undefined} wert={z.menge} onWert={(menge) => onAendern({ menge })} min={gelesen !== null && vergleiche(gelesen, "1") < 0 ? "0" : "1"} />
            {einheit && <span className="text-sm text-gedaempft">{einheitZu(gelesen ?? "0", einheit)}</span>}
          </div>
          <FeldFehler text={mengenFehler} />
        </div>
        <OrtFeld knapp wert={z.ort} onWahl={(ort) => onAendern({ ort })} />
        {mitAblauf ? (
          <Eingabefeld type="date" aria-label={`Ablaufdatum ${z.text}`} value={z.ablaufAm} onChange={(e) => onAendern({ ablaufAm: e.target.value })} />
        ) : (
          <Button variante="geist" className="-ml-3 justify-self-start" onClick={() => setMitAblauf(true)}>
            <CalendarPlus aria-hidden />
            Ablaufdatum
          </Button>
        )}
      </div>
    </li>
  );
}

function FeldFehler({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="mt-1 text-xs font-medium text-fehler">
      {text}
    </p>
  ) : null;
}

/** Unbekannte Ware: Name und Einheit genügen. */
function NeueWare({ vorgabe, geschaeftId, einheiten, gruppen, onFertig, onSchliessen }: {
  vorgabe: string;
  geschaeftId: string;
  einheiten: { id: string; name: string }[];
  gruppen: { id: string; name: string }[];
  onFertig: (ergebnis: WertErgebnis<EinkaufZeile> | null) => boolean;
  onSchliessen: () => void;
}) {
  const basis = useId();
  const [fehler, setFehler] = useState<{ meldung: string; felder: Record<string, string> } | null>(null);
  const [laeuft, starte] = useTransition();
  return (
    <Dialog offen onSchliessen={onSchliessen} titel="Neuer Gegenstand" unten>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          // Das Popup steht im Seitenbaum unter der Liste; sein Absenden gilt nur ihm.
          e.stopPropagation();
          const daten = Object.fromEntries(new FormData(e.currentTarget));
          starte(async () => {
            const ergebnis = await wareAnlegen({ ...daten, geschaeftIds: geschaeftId }).catch(() => null);
            if (onFertig(ergebnis)) onSchliessen();
            else if (ergebnis?.status === "fehler") setFehler({ meldung: ergebnis.meldung, felder: ergebnis.feldFehler ?? {} });
          });
        }}
      >
        {fehler && <Meldung>{fehler.meldung}</Meldung>}
        <Formularfeld id={`${basis}-name`} beschriftung="Name" pflicht fehler={fehler?.felder.name}>
          <Eingabefeld name="name" autoComplete="off" defaultValue={vorgabe} />
        </Formularfeld>
        <div className="grid grid-cols-2 gap-4">
          <Formularfeld id={`${basis}-einheit`} beschriftung="Einheit" fehler={fehler?.felder.einheitId}>
            <Auswahl name="einheitId" optionen={einheiten.map((e) => ({ wert: e.id, text: e.name }))} />
          </Formularfeld>
          <Formularfeld id={`${basis}-mindest`} beschriftung="Mindestbestand" fehler={fehler?.felder.mindestbestand}>
            <Eingabefeld name="mindestbestand" inputMode="decimal" autoComplete="off" />
          </Formularfeld>
        </div>
        <Formularfeld id={`${basis}-gruppe`} beschriftung="Artikelgruppe" fehler={fehler?.felder.gruppeId} hinweis="Sorten, die sich gegenseitig ersetzen; ihr Bestand zählt zusammen.">
          <GruppenWahl name="gruppeId" optionen={gruppen.map((g) => ({ wert: g.id, text: g.name }))} vorgabe="" />
        </Formularfeld>
        <div className="flex justify-end gap-2">
          <Button variante="sekundaer" onClick={onSchliessen}>
            Abbrechen
          </Button>
          <Button type="submit" disabled={laeuft}>
            {laeuft ? "Bitte warten …" : "Anlegen und übernehmen"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Verwerfen({ id, vorher }: { id: string; vorher: () => void }) {
  const router = useRouter();
  const [offen, setOffen] = useState(false);
  const [laeuft, starte] = useTransition();
  return (
    <>
      <Button variante="sekundaer" className="h-12" onClick={() => setOffen(true)}>
        Verwerfen
      </Button>
      <Dialog
        offen={offen}
        onSchliessen={() => setOffen(false)}
        titel="Einkauf verwerfen?"
        beschreibung="Eingebucht wird dann nichts. Die Haken auf der Einkaufsliste bleiben."
        aktionen={
          <>
            <Button variante="sekundaer" onClick={() => setOffen(false)}>
              Weiter bearbeiten
            </Button>
            <Button
              variante="gefahr"
              disabled={laeuft}
              onClick={() =>
                starte(async () => {
                  const ergebnis = await einkaufVerwerfen(id).catch(() => null);
                  if (ergebnis?.status !== "ok") {
                    zeigeFehler(ergebnis?.status === "fehler" ? ergebnis.meldung : "Keine Verbindung. Bitte noch einmal versuchen.");
                    return;
                  }
                  vorher();
                  router.push("/shopping");
                })
              }
            >
              Verwerfen
            </Button>
          </>
        }
      />
    </>
  );
}
