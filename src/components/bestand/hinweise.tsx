import { Abzeichen } from "@/components/ui/abzeichen";
import { zeigeAblauf, type AblaufStand } from "@/lib/datum";

const gross = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function AblaufAbzeichen({ ablauf, heute }: { ablauf: { am: string; stand: AblaufStand }; heute: string }) {
  return <Abzeichen ton={ablauf.stand === "abgelaufen" ? "fehler" : "warnung"}>{gross(zeigeAblauf(ablauf.am, heute))}</Abzeichen>;
}

/** Was an einem Gegenstand Aufmerksamkeit braucht; ohne Hinweise nichts. */
export function Hinweise({ ablauf, verliehenAn, nachkaufen, heute }: {
  ablauf: { am: string; stand: AblaufStand } | null;
  verliehenAn: string[];
  nachkaufen?: boolean;
  heute: string;
}) {
  if (!ablauf && verliehenAn.length === 0 && !nachkaufen) return null;
  return (
    <span className="flex min-w-0 flex-wrap gap-1.5">
      {ablauf && <AblaufAbzeichen ablauf={ablauf} heute={heute} />}
      {nachkaufen && <Abzeichen ton="akzent">Nachkaufen</Abzeichen>}
      {verliehenAn.map((an) => (
        <Abzeichen key={an} className="max-w-full">
          <span className="truncate">Verliehen an {an}</span>
        </Abzeichen>
      ))}
    </span>
  );
}
