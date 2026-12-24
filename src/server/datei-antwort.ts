import { dateiRichtlinie } from "@/lib/kopfzeilen";
import type { AnhangDatei } from "@/server/dienste/anhaenge";

/** Dateiname im Kopf nach RFC 6266: lesbar für alte Browser, vollständig in UTF-8 für alle anderen. */
export function dateinameImKopf(dateiname: string): string {
  const ascii = dateiname.replace(/[^\x20-\x7e]/g, "_").replace(/["\\%;]/g, "_");
  const utf8 = encodeURIComponent(dateiname).replace(/['()*!]/g, (z) => `%${z.charCodeAt(0).toString(16).toUpperCase()}`);
  return `inline; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

/**
 * Antwort mit einer Datei. `no-cache` heißt: aufheben erlaubt, aber jedes Mal nachfragen. So gilt ein entzogenes Recht sofort, und
 * trotzdem geht ein unverändertes Bild nicht noch einmal über die Leitung. Vorher die Rechte prüfen, auch für 304.
 */
export async function dateiAntwort(anfrage: Request, datei: AnhangDatei): Promise<Response> {
  const etag = `"${datei.kennung}"`;
  const kopf = { ETag: etag, "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": dateiRichtlinie(datei.mimeTyp) };
  const bekannt = (anfrage.headers.get("if-none-match") ?? "").split(",").map((e) => e.trim().replace(/^W\//, ""));
  if (bekannt.includes(etag)) return new Response(null, { status: 304, headers: kopf });
  const inhalt = await datei.lese();
  return new Response(inhalt, {
    headers: { ...kopf, "Content-Type": datei.mimeTyp, "Content-Length": String(inhalt.length), "Content-Disposition": dateinameImKopf(datei.dateiname) },
  });
}
