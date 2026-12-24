import { resolve } from "node:path";
import { appAdresse } from "@/lib/app-adresse";
import { leseAdresse } from "@/server/anmeldung/adresse";
import { istTestPerson } from "@/server/anmeldung/test-personen";
import { testAnmeldungErlaubt } from "@/server/anmeldung/test-schalter";

/** Prüft die Umgebung beim Start von App und Worker. Wirft mit verständlicher Meldung, wenn etwas fehlt. */
export function pruefeUmgebungBeimStart(): void {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL ist nicht gesetzt (Vorlage: .env.example).");
  datenOrdner();
}

/** Ordner für hochgeladene Dateien. Nur in der Entwicklung gibt es eine Vorgabe: Anderswo gingen Dateien sonst unbemerkt verloren. */
export function datenOrdner(): string {
  const ordner = process.env.DATA_DIR?.trim() || (process.env.NODE_ENV === "production" ? "" : "daten");
  if (!ordner) throw new Error("DATA_DIR ist nicht gesetzt: Ordner für Fotos und Dokumente (Vorlage: .env.example).");
  return resolve(/* turbopackIgnore: true */ process.cwd(), ordner);
}

export function istTestAnmeldungAktiv(): boolean {
  return testAnmeldungErlaubt(process.env.NODE_ENV, process.env.DATABASE_URL);
}

const wert = (name: string) => process.env[name]?.trim() ?? "";
const adminEintraege = () => wert("ADMIN_EMAILS").split(",").filter((e) => e.trim());

/** Adressen aus ADMIN_EMAILS, normalisiert: immer zugelassen, immer Administrator. */
export function adminAdressen(): string[] {
  return [...new Set(adminEintraege().map(leseAdresse).filter((a) => a !== null))];
}

export type AnbieterId = "google" | "oidc";

const ANGABEN = {
  google: ["AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET"],
  oidc: ["AUTH_OIDC_ISSUER", "AUTH_OIDC_ID", "AUTH_OIDC_SECRET", "AUTH_OIDC_NAME"],
} as const;

/** Anbieter, deren Angaben vollständig sind. */
export function eingerichteteAnbieter() {
  const vollstaendig = (id: AnbieterId) => ANGABEN[id].every(wert);
  return {
    google: vollstaendig("google") ? { id: wert("AUTH_GOOGLE_ID"), secret: wert("AUTH_GOOGLE_SECRET") } : null,
    oidc: vollstaendig("oidc")
      ? { issuer: wert("AUTH_OIDC_ISSUER"), id: wert("AUTH_OIDC_ID"), secret: wert("AUTH_OIDC_SECRET"), name: wert("AUTH_OIDC_NAME") }
      : null,
  };
}

/** Für die Anmeldeseite, ohne Geheimnisse. */
export function anbieterListe(): { id: AnbieterId; name: string }[] {
  const { google, oidc } = eingerichteteAnbieter();
  return [...(google ? [{ id: "google" as const, name: "Google" }] : []), ...(oidc ? [{ id: "oidc" as const, name: oidc.name }] : [])];
}

/** https, oder http auf demselben Rechner. */
export function istSichereAdresse(adresse: string): boolean {
  if (!URL.canParse(adresse)) return false;
  const { protocol, hostname } = new URL(adresse);
  return protocol === "https:" || (protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname));
}

const GEHEIMNIS_LAENGE = 32;

/**
 * Prüft beim Start der App (nicht des Workers) alles zur Anmeldung und nennt sämtliche Mängel auf einmal, ohne Werte zu wiederholen.
 * In der Entwicklung genügt die Test-Anmeldung; Falsches fällt aber auch dort auf. Setzt AUTH_URL für Auth.js auf die reine Herkunft.
 */
export function pruefeAnmeldungBeimStart(): void {
  const produktion = process.env.NODE_ENV === "production";
  const maengel: string[] = [];

  const adresse = appAdresse();
  if (!adresse) {
    if (produktion) maengel.push("AUTH_URL fehlt: die Adresse, unter der die App aufgerufen wird, z. B. https://inventar.example.de");
  } else if (!URL.canParse(adresse) || !/^https?:$/.test(new URL(adresse).protocol) || new URL(adresse).pathname !== "/") {
    maengel.push("AUTH_URL muss eine Adresse ohne Pfad sein, z. B. https://inventar.example.de");
  } else if (produktion && !istSichereAdresse(adresse)) {
    maengel.push("AUTH_URL muss mit https:// beginnen (http nur für localhost)");
  } else {
    if (!wert("AUTH_URL")) console.warn("Hinweis: APP_URL heißt jetzt AUTH_URL. Bitte in der .env umbenennen.");
    process.env.AUTH_URL = new URL(adresse).origin;
  }

  const anbieter = eingerichteteAnbieter();
  const einer = Object.values(anbieter).some(Boolean);
  for (const [id, namen] of Object.entries(ANGABEN)) {
    const fehlend = namen.filter((n) => !wert(n));
    if (fehlend.length > 0 && fehlend.length < namen.length) {
      const text = `Anbieter „${id}“ ist unvollständig: ${fehlend.join(", ")} fehlt`;
      if (produktion && !einer) maengel.push(text);
      else console.warn(`Hinweis: ${text}. Er erscheint nicht auf der Anmeldeseite.`);
    }
  }
  if (produktion && !einer) maengel.push("Kein Anmeldeanbieter eingerichtet: AUTH_GOOGLE_ID und AUTH_GOOGLE_SECRET setzen");
  if (anbieter.oidc && !istSichereAdresse(anbieter.oidc.issuer)) maengel.push("AUTH_OIDC_ISSUER muss mit https:// beginnen (http nur für localhost)");

  if ((produktion || einer) && wert("AUTH_SECRET").length < GEHEIMNIS_LAENGE) {
    maengel.push(`AUTH_SECRET ${wert("AUTH_SECRET") ? "ist zu kurz" : "fehlt"}: mindestens ${GEHEIMNIS_LAENGE} zufällige Zeichen, z. B. aus „openssl rand -base64 32“`);
  }

  const eintraege = adminEintraege();
  if (produktion && eintraege.length === 0) maengel.push("ADMIN_EMAILS fehlt: mindestens eine E-Mail-Adresse, mehrere mit Komma getrennt");
  eintraege.forEach((eintrag, i) => {
    const gelesen = leseAdresse(eintrag);
    if (!gelesen || istTestPerson(gelesen)) maengel.push(`ADMIN_EMAILS: Eintrag ${i + 1} ist keine gültige E-Mail-Adresse`);
  });

  if (maengel.length > 0) throw new Error(`Die Anmeldung ist nicht richtig eingerichtet (Vorlage: .env.example, im Betrieb stack.env.example).\n${maengel.map((m) => `- ${m}`).join("\n")}`);
}
