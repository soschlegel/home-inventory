// Annahme eines Uploads: Herkunft prüfen und den Körper mit fester Obergrenze einlesen.

import { appAdresse } from "@/lib/app-adresse";
import { zeigeGroesse } from "@/lib/anhang";
import { VerbotenFehler, ZuGrossFehler } from "@/server/access/fehler";

/** Eigene Adresse laut AUTH_URL; ohne sie (nur Entwicklung) laut Host. */
function istEigene(herkunft: URL, kopf: Headers): boolean {
  const adresse = appAdresse();
  return adresse ? herkunft.origin === new URL(adresse).origin : herkunft.host === kopf.get("host")?.toLowerCase();
}

/**
 * Nimmt nur Anfragen von Seiten derselben Adresse an: Sonst könnte eine fremde Seite im Browser
 * eines Angemeldeten hochladen. Browser setzen `Origin` bei POST immer und lassen es sich nicht vorgeben.
 */
export function pruefeHerkunft(kopf: Headers): void {
  const herkunft = kopf.get("origin");
  if (!herkunft || !URL.canParse(herkunft) || !istEigene(new URL(herkunft), kopf)) {
    throw new VerbotenFehler("Diese Anfrage kommt nicht aus der App.");
  }
}

/** Liest den Körper und bricht ab, sobald er größer als `hoechstens` ist; die Angabe im Kopf spart nur den Weg dorthin. */
export async function leseKoerper(anfrage: Request, hoechstens: number): Promise<Uint8Array> {
  const zuGross = () => new ZuGrossFehler(`Die Datei ist größer als ${zeigeGroesse(hoechstens)}.`);
  if (Number(anfrage.headers.get("content-length") ?? 0) > hoechstens) throw zuGross();
  if (!anfrage.body) return new Uint8Array();
  const teile: Uint8Array[] = [];
  let groesse = 0;
  const leser = anfrage.body.getReader();
  for (;;) {
    const { done, value } = await leser.read();
    if (done) return Buffer.concat(teile, groesse);
    groesse += value.length;
    if (groesse > hoechstens) {
      await leser.cancel().catch(() => {});
      throw zuGross();
    }
    teile.push(value);
  }
}
