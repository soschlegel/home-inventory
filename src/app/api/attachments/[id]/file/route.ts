import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { dateiAntwort } from "@/server/datei-antwort";
import { ladeAnhangDatei } from "@/server/dienste/anhaenge";

export const GET = mitFehlerbehandlung(async (anfrage: Request, { params }: RouteContext<"/api/attachments/[id]/file">) => {
  const akteur = await verlangeAkteur();
  return dateiAntwort(anfrage, await ladeAnhangDatei(akteur, (await params).id));
});
