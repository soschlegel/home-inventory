import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeEinkaufsliste, wendeAenderungenAn } from "@/server/dienste/einkaufsliste";
import { pruefeHerkunft } from "@/server/hochladen";

const FRISCH = { headers: { "Cache-Control": "no-store" } };

/** Die ganze Einkaufsliste in einem Abruf; die Sicht je Geschäft bildet der Browser. */
export const GET = mitFehlerbehandlung(async () => Response.json({ liste: await ladeEinkaufsliste(await verlangeAkteur()) }, FRISCH));

/** Haken und freie Einträge aus der Warteschlange des Browsers, auch verspätet und mehrfach. */
export const POST = mitFehlerbehandlung(async (anfrage: Request) => {
  pruefeHerkunft(anfrage.headers);
  const akteur = await verlangeAkteur();
  const aenderungen: unknown = await anfrage.json().catch(() => null);
  return Response.json(await wendeAenderungenAn(akteur, aenderungen), FRISCH);
});
