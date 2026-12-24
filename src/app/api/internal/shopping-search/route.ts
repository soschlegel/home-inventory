import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { sucheFuerListe } from "@/server/dienste/einkaufsliste";

/** Gruppen und Gegenstände beim Tippen, zum Ergänzen der Einkaufsliste und eines Einkaufs. */
export const GET = mitFehlerbehandlung(async (anfrage: Request) => {
  const eingabe = new URL(anfrage.url).searchParams.get("q") ?? "";
  return Response.json(await sucheFuerListe(await verlangeAkteur(), eingabe.slice(0, 200)), { headers: { "Cache-Control": "no-store" } });
});
