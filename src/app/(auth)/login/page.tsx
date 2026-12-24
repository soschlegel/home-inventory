import { FlaskConical, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MarkenZeichen } from "@/components/rahmen/marke";
import { ThemaUmschalter } from "@/components/rahmen/thema-umschalter";
import { Button } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { sicheresZiel } from "@/lib/rueckweg";
import { ladeSitzungsStand } from "@/server/access/akteur";
import type { Ablehnung } from "@/server/anmeldung/abgleich";
import { anbieterListe, istTestAnmeldungAktiv } from "@/server/umgebung";
import { mitAnbieterAnmelden, testAnmelden } from "./aktionen";
import { GoogleKnopf } from "./google-knopf";

export const metadata: Metadata = { title: "Anmelden" };

const FEHLER: Record<Ablehnung | "provider", string> = {
  "not-allowed": "Dieses Konto ist hier nicht zugelassen. Mit einem anderen Konto versuchen oder beim Administrator um eine Freigabe bitten.",
  "not-verified": "Die E-Mail-Adresse dieses Kontos ist beim Anbieter nicht bestätigt. Bitte dort bestätigen und noch einmal anmelden.",
  "address-taken": "Die E-Mail-Adresse dieses Kontos gehört hier schon zu einer anderen Person. Bitte an den Administrator wenden.",
  "other-account": "Zu dieser E-Mail-Adresse gehört hier ein anderes Konto desselben Anbieters. Bitte an den Administrator wenden.",
  provider: "Der Anbieter ist gerade nicht erreichbar. Bitte später noch einmal versuchen.",
};
const HINWEIS: Record<string, string> = {
  expired: "Die Sitzung ist abgelaufen. Bitte erneut anmelden.",
  revoked: "Der Zugang wurde beendet.",
  cancelled: "Die Anmeldung wurde abgebrochen.",
};
const SONST = "Die Anmeldung hat nicht geklappt oder zu lange gedauert. Bitte noch einmal versuchen.";

const eintrag = (texte: Record<string, string>, schluessel: string) => (Object.hasOwn(texte, schluessel) ? texte[schluessel] : undefined);

export default async function AnmeldenSeite({ searchParams }: PageProps<"/login">) {
  // `error` setzt neben der App auch Auth.js mit eigenen Werten. Unbekanntes wird nie angezeigt.
  const { error, reason, returnTo } = await searchParams;
  const ziel = sicheresZiel(returnTo);
  if ((await ladeSitzungsStand()).stand === "ok") redirect(ziel);
  const meldung = error ? (eintrag(FEHLER, String(error)) ?? SONST) : null;
  const hinweis = eintrag(HINWEIS, String(reason));
  const anbieter = anbieterListe();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-10">
      <div className="flex flex-col items-center gap-4 text-center">
        <MarkenZeichen gross />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hausinventar</h1>
          <p className="mt-1 text-gedaempft">Wissen, was wo im Haus liegt.</p>
        </div>
      </div>
      <Karte className="flex w-full max-w-sm flex-col gap-5 p-6">
        {meldung ? <Meldung>{meldung}</Meldung> : hinweis && <Meldung ton="hinweis">{hinweis}</Meldung>}
        {anbieter.length > 0 ? (
          <form action={mitAnbieterAnmelden} className="flex flex-col gap-3">
            <input type="hidden" name="zurueck" value={ziel} />
            {anbieter.map((a) =>
              a.id === "google" ? (
                <GoogleKnopf key={a.id} name="anbieter" value={a.id} />
              ) : (
                <Button key={a.id} type="submit" name="anbieter" value={a.id} variante="sekundaer" className="w-full">
                  <KeyRound aria-hidden />
                  <span className="truncate">Mit {a.name} anmelden</span>
                </Button>
              ),
            )}
          </form>
        ) : (
          <p className="text-sm text-gedaempft">Es ist noch kein Anbieter eingerichtet. Wie das geht, steht in der README.</p>
        )}
        {istTestAnmeldungAktiv() && <TestAnmeldung ziel={ziel} />}
      </Karte>
      <ThemaUmschalter />
    </main>
  );
}

function TestAnmeldung({ ziel }: { ziel: string }) {
  return (
    <section className="flex flex-col gap-5 border-t border-rand pt-5">
      <div>
        <h2 className="flex items-center gap-2 font-semibold tracking-tight">
          <FlaskConical className="size-4 text-akzent" aria-hidden />
          Test-Anmeldung
        </h2>
        <p className="mt-1 text-sm text-gedaempft">Ohne Passwort, nur in der Entwicklung.</p>
      </div>
      <form action={testAnmelden} className="flex flex-col gap-2">
        <input type="hidden" name="zurueck" value={ziel} />
        <Button type="submit" name="rolle" value="ADMIN">
          Als Test-Admin anmelden
        </Button>
        <Button type="submit" name="rolle" value="EDITOR" variante="sekundaer">
          Als Test-Bearbeiter anmelden
        </Button>
        <Button type="submit" name="rolle" value="VIEWER" variante="sekundaer">
          Als Test-Betrachter anmelden
        </Button>
      </form>
    </section>
  );
}
