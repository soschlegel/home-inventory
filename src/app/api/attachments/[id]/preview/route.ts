import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { dateiAntwort } from "@/server/datei-antwort";
import { ladeAnhangVorschau } from "@/server/dienste/anhaenge";

/** `?size=160|480|1280` */
export const GET = mitFehlerbehandlung(async (anfrage: Request, { params }: RouteContext<"/api/attachments/[id]/preview">) => {
  const akteur = await verlangeAkteur();
  return dateiAntwort(anfrage, await ladeAnhangVorschau(akteur, (await params).id, new URL(anfrage.url).searchParams.get("size")));
});
