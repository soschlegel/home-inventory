"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";

const EREIGNIS = "inventar-rueckmeldung";
const DAUER_MS = 3500;
const DAUER_MIT_AKTION_MS = 10_000;

interface Detail {
  text: string;
  fehler?: boolean;
  /** Knopf, z. B. „Rückgängig“ nach dem Umlagern */
  aktion?: { text: string; ausfuehren: () => void | Promise<void> };
}

/** Kurze Rückmeldung nach einer Aktion („Gespeichert“); erscheint unten und verschwindet von selbst. */
export function zeigeRueckmeldung(text: string, aktion?: Detail["aktion"]) {
  window.dispatchEvent(new CustomEvent<Detail>(EREIGNIS, { detail: { text, aktion } }));
}

/** Wie `zeigeRueckmeldung` für etwas, das nicht geklappt hat und kein Formular hat, das es melden könnte. */
export function zeigeFehler(text: string) {
  window.dispatchEvent(new CustomEvent<Detail>(EREIGNIS, { detail: { text, fehler: true } }));
}

/**
 * Anzeige der Rückmeldungen (einmal je Seite, im Wurzel-Layout). Der Bereich mit `role="status"` steht immer im Dokument,
 * damit Screenreader neue Texte ansagen; sichtbar ist er nur mit Text. Am Handy über der unteren Leiste.
 */
export function Rueckmeldungen() {
  const [meldung, setMeldung] = useState<(Detail & { nr: number }) | null>(null);

  useEffect(() => {
    const zeigen = (e: Event) => setMeldung((alt) => ({ ...(e as CustomEvent<Detail>).detail, nr: (alt?.nr ?? 0) + 1 }));
    window.addEventListener(EREIGNIS, zeigen);
    return () => window.removeEventListener(EREIGNIS, zeigen);
  }, []);

  useEffect(() => {
    if (!meldung) return;
    const t = window.setTimeout(() => setMeldung(null), meldung.aktion || meldung.fehler ? DAUER_MIT_AKTION_MS : DAUER_MS);
    return () => window.clearTimeout(t);
  }, [meldung]);

  const aktion = meldung?.aktion;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--leiste-unten)+var(--rand-unten)+0.75rem)] z-50 flex justify-center px-4 lg:bottom-6"
    >
      {meldung && (
        <p
          key={meldung.nr}
          className="pointer-events-auto flex min-h-11 max-w-lg items-center gap-2 rounded-lg border border-rand-stark bg-flaeche px-4 text-sm font-medium shadow-lg"
        >
          {meldung.fehler ? <AlertCircle className="size-4 shrink-0 text-fehler" aria-hidden /> : <CheckCircle2 className="size-4 shrink-0 text-erfolg" aria-hidden />}
          <span className="line-clamp-3 min-w-0 py-2 break-words">{meldung.text}</span>
          {aktion && (
            <button
              type="button"
              onClick={() => {
                setMeldung(null);
                void aktion.ausfuehren();
              }}
              className="-mr-2 ml-1 inline-flex shrink-0 min-h-11 items-center rounded-md px-3 font-semibold text-akzent underline-offset-4 hover:underline"
            >
              {aktion.text}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
