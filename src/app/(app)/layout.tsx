import { Rahmen } from "@/components/rahmen/rahmen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben, ROLLEN_BEZEICHNUNG } from "@/server/access/regeln";
import { VERSION } from "@/version";
import { abmelden } from "./aktionen";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const akteur = await akteurFuerSeite();
  const { id, name, email, rolle } = akteur.nutzer;
  return (
    <Rahmen nutzer={{ id, name: name ?? email, rolle: ROLLEN_BEZEICHNUNG[rolle] }} darfSchreiben={darfSchreiben(akteur)} abmelden={abmelden} version={VERSION}>
      {children}
    </Rahmen>
  );
}
