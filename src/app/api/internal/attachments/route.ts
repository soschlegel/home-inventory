import { MAX_DATEI } from "@/lib/anhang";
import { appAdresse } from "@/lib/app-adresse";
import { sicherheitsKopfzeilen } from "@/lib/kopfzeilen";
import { istHttps } from "@/lib/sitzungs-cookie";
import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { legeAnhangAn } from "@/server/dienste/anhaenge";
import { leseKoerper, pruefeHerkunft } from "@/server/hochladen";

const nimmAn = mitFehlerbehandlung(async (anfrage: Request) => {
  pruefeHerkunft(anfrage.headers);
  const akteur = await verlangeAkteur();
  verlangeSchreiben(akteur);
  const ort = new URL(anfrage.url).searchParams.get("target") ?? "";
  const kopf = anfrage.headers.get("x-dateiname") ?? "";
  let dateiname = "";
  try {
    dateiname = decodeURIComponent(kopf);
  } catch {
    // Unlesbarer Name: Der Dienst vergibt einen.
  }
  return Response.json(await legeAnhangAn(akteur, ort, { inhalt: await leseKoerper(anfrage, MAX_DATEI), dateiname }));
});

/**
 * Nimmt eine Datei an: der Körper ist die Datei selbst, `?target=gegenstand:<id>` ihr Ort, `X-Dateiname` ihr Name (URL-kodiert). Eine
 * Datei je Anfrage, damit jede ihren eigenen Fortschritt und Fehler hat. Die Route läuft an src/proxy.ts vorbei (Begründung
 * dort), prüft darum alles selbst und setzt auch die Kopfzeilen.
 */
export async function POST(anfrage: Request): Promise<Response> {
  const antwort = await nimmAn(anfrage);
  for (const [name, wert] of Object.entries(sicherheitsKopfzeilen({ https: istHttps(appAdresse()) }))) antwort.headers.set(name, wert);
  antwort.headers.set("Cache-Control", "no-store");
  return antwort;
}
