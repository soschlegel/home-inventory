import { ArrowRight, CalendarClock, Check, Clock, HandHelping, MapPinned, Package, Search, ShoppingCart, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { mitBildern, Vorschaubild } from "@/components/anhaenge/vorschaubild";
import { AblaufAbzeichen } from "@/components/bestand/hinweise";
import { OrtPfad } from "@/components/bestand/ort-anzeige";
import { Suche } from "@/components/bestand/suchfeld";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { cn } from "@/lib/cn";
import { zeigeTag } from "@/lib/datum";
import { zeigeMenge } from "@/lib/menge";
import type { OrtAnzeige } from "@/lib/ort";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { ladeStart } from "@/server/dienste/uebersicht";

export default async function StartSeite() {
  const akteur = await akteurFuerSeite();
  const start = await ladeStart(akteur);
  if (start.neu.gesamt === 0) return <ErsteSchritte raeume={start.raeume} schreiben={darfSchreiben(akteur)} />;

  const { ablauf, einkaufen, verliehen, neu, heute } = start;
  return (
    <>
      <h1 className="sr-only">Start</h1>
      <Suche darfSchreiben={darfSchreiben(akteur)} heute={heute}>
        <div className="raster-start mt-8">
          {ablauf.gesamt > 0 && (
            <Uebersicht icon={CalendarClock} titel="Läuft ab" gesamt={ablauf.gesamt} href="/items?notice=expiring&sort=expiry">
              {ablauf.eintraege.map((g) => (
                <Eintrag key={g.id} href={`/items/${g.id}`} name={g.name} abzeichen unten={<ErsterOrt orte={g.orte} />}>
                  {g.ablauf && <AblaufAbzeichen ablauf={g.ablauf} heute={heute} />}
                </Eintrag>
              ))}
            </Uebersicht>
          )}
          {einkaufen.gesamt > 0 && (
            <Uebersicht icon={ShoppingCart} titel="Einkaufen" gesamt={einkaufen.gesamt} href="/shopping">
              {einkaufen.eintraege.map((e) => (
                <Eintrag
                  key={e.schluessel}
                  href="/shopping"
                  name={e.name}
                  unten={e.bedarf ? `${zeigeMenge(e.bedarf.bestand, null)} von ${zeigeMenge(e.bedarf.mindestbestand, e.einheit)} da` : "Von Hand eingetragen"}
                >
                  {e.soll && <span className="text-sm font-medium tabular-nums">{zeigeMenge(e.soll, e.einheit)}</span>}
                </Eintrag>
              ))}
            </Uebersicht>
          )}
          {verliehen.gesamt > 0 && (
            <Uebersicht icon={HandHelping} titel="Verliehen" gesamt={verliehen.gesamt} href="/items?notice=lent">
              {verliehen.eintraege.map((v) => (
                <Eintrag key={v.exemplarId} href={`/items/${v.gegenstandId}`} name={v.name} abzeichen unten={`an ${v.an}, seit ${zeigeTag(v.seit)}`}>
                  {v.bis && <Abzeichen ton={v.ueberfaellig ? "fehler" : "neutral"}>{v.ueberfaellig ? "Überfällig seit" : "Zurück am"} {zeigeTag(v.bis)}</Abzeichen>}
                </Eintrag>
              ))}
            </Uebersicht>
          )}
          <Uebersicht icon={Clock} titel="Zuletzt erfasst" gesamt={neu.gesamt} href="/items?sort=newest">
            {neu.eintraege.map((g) => (
              <Eintrag key={g.id} href={`/items/${g.id}`} name={g.name} unten={<ErsterOrt orte={g.orte} />} bild={mitBildern(neu.eintraege) ? <Vorschaubild id={g.bild} /> : undefined}>
                <span className="text-sm text-gedaempft tabular-nums">{zeigeMenge(g.bestand, g.einheit)}</span>
              </Eintrag>
            ))}
          </Uebersicht>
        </div>
      </Suche>
    </>
  );
}

/** Karte mit den ersten Einträgen; der Kopf führt zu allen. */
function Uebersicht({ icon: Icon, titel, gesamt, href, children }: { icon: LucideIcon; titel: string; gesamt: number; href: string; children: ReactNode }) {
  return (
    <Karte className="flex min-w-0 flex-col">
      <h2>
        <Link href={href} className="flex min-h-13 items-center gap-2.5 rounded-t-xl px-4 font-semibold tracking-tight hover:bg-flaeche-2">
          <Icon className="size-[1.125rem] shrink-0 text-akzent" aria-hidden />
          <span className="flex-1">{titel}</span>
          <span className="text-sm font-normal text-gedaempft tabular-nums">Alle {gesamt}</span>
          <ArrowRight className="size-4 text-gedaempft" aria-hidden />
        </Link>
      </h2>
      <ul className="divide-y divide-rand border-t border-rand">{children}</ul>
    </Karte>
  );
}

/** `abzeichen`: Rechts steht ein breites Abzeichen; auf schmalen Karten rutscht es darunter. */
function Eintrag({ href, name, unten, abzeichen, bild, children }: { href: string; name: string; unten: ReactNode; abzeichen?: boolean; bild?: ReactNode; children?: ReactNode }) {
  return (
    <li className="last:[&>a]:rounded-b-xl">
      <Link href={href} className="flex min-h-15 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-flaeche-2">
        {bild}
        <span className={cn("min-w-0", abzeichen ? "flex-[1_1_13rem]" : "flex-[1_1_9rem]")}>
          <span className="line-clamp-2 font-medium break-words">{name}</span>
          <span className="block text-sm text-gedaempft">{unten}</span>
        </span>
        {children}
      </Link>
    </li>
  );
}

function ErsterOrt({ orte }: { orte: { ort: OrtAnzeige }[] }) {
  if (orte.length === 0) return "Nichts mehr da";
  return (
    <>
      <OrtPfad ort={orte[0].ort} />
      {orte.length > 1 && ` +${orte.length - 1}`}
    </>
  );
}

function ErsteSchritte({ raeume, schreiben }: { raeume: number; schreiben: boolean }) {
  const schritte: { icon: LucideIcon; titel: string; text: string; fertig?: boolean; href?: string; link?: string }[] = [
    {
      icon: MapPinned,
      titel: "Orte festlegen",
      text: raeume > 0 ? `${raeume === 1 ? "Ein Raum ist" : `${raeume} Räume sind`} angelegt. Schränke, Regale und Kisten darin machen das Finden genauer.` : "Räume und was darin steht: Schränke, Regale, Kisten – beliebig ineinander.",
      fertig: raeume > 0,
      href: "/locations",
      link: raeume > 0 || !schreiben ? "Zu den Orten" : "Räume anlegen",
    },
    {
      icon: Package,
      titel: "Gegenstände erfassen",
      text: "Ein Name genügt. Menge, Ort und Ablaufdatum kommen dazu, wenn sie nützen.",
      ...(schreiben && { href: "/new", link: "Ersten Gegenstand erfassen" }),
    },
    { icon: Search, titel: "Wiederfinden", text: "Hier steht dann das Suchfeld. Jeder Treffer nennt Ort und Menge." },
  ];
  return (
    <>
      <Seitenkopf titel="Noch ist nichts erfasst" beschreibung="In drei Schritten zum Überblick, was wo im Haus liegt." />
      <ol className="raster-karte max-w-6xl">
        {schritte.map(({ icon: Icon, titel, text, fertig, href, link }, i) => (
          <li key={titel} className="flex">
            <Karte className="flex w-full flex-col p-5">
              <div className="mb-4 flex items-center justify-between">
                <span className={cn("flex size-10 items-center justify-center rounded-lg", fertig ? "bg-erfolg-weich text-erfolg" : "bg-akzent-weich text-akzent-weich-text")}>
                  {fertig ? <Check className="size-5" aria-hidden /> : <Icon className="size-5" aria-hidden />}
                </span>
                <span className="text-sm font-medium text-gedaempft tabular-nums" aria-hidden>
                  {i + 1}
                </span>
              </div>
              <h2 className="font-semibold tracking-tight">{titel}</h2>
              <p className="mt-1 flex-1 text-sm text-gedaempft">{text}</p>
              {href && (
                <Link href={href} className="mt-3 -mb-2 inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-akzent underline-offset-4 hover:underline">
                  {link}
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              )}
            </Karte>
          </li>
        ))}
      </ol>
    </>
  );
}
