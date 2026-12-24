import { mitFehlerbehandlung } from "@/server/access/antwort";
import { verlangeAkteur } from "@/server/access/akteur";
import { findeAehnliche } from "@/server/dienste/gegenstaende";

/** Nur für die eigene Oberfläche: Beim Tippen lassen sich überholte Abrufe abbrechen, Server Actions nicht. */
export const GET = mitFehlerbehandlung(async (anfrage: Request) => {
  const eingabe = new URL(anfrage.url).searchParams.get("q") ?? "";
  return Response.json(await findeAehnliche(await verlangeAkteur(), eingabe.slice(0, 200)), { headers: { "Cache-Control": "no-store" } });
});
