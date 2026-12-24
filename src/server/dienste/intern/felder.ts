// Bausteine der Eingabe-Schemas. Formulare schicken Text: Leeres wird null, ein fehlendes Feld bleibt undefined und lässt beim
// Ändern den gespeicherten Wert stehen.

import { z } from "zod";
import { alsDatum } from "@/lib/datum";
import { istFarbName } from "@/lib/farben";
import { leseCent } from "@/lib/geld";
import { istSpeicherbar, leseMenge } from "@/lib/menge";
import { leseOrt } from "@/lib/ort";
import { istSymbolName } from "@/lib/symbole";

/** Einheitliche Zeichenform; das Nullzeichen kann Postgres nicht speichern. */
const sauber = (text: string) => text.normalize("NFC").replaceAll("\0", "");

/** Pflichtfeld, einzeilig */
export const name = (max = 120, fehlt = "Bitte einen Namen angeben.") =>
  z
    .string(fehlt)
    .transform((t) => sauber(t).replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1, fehlt).max(max, `Höchstens ${max} Zeichen.`));

const wahlweise = <S extends z.ZodType>(schema: S) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), schema.nullable().optional());

export const zeile = (max = 200) => wahlweise(name(max));

export const text = (max = 5000) =>
  wahlweise(
    z
      .string("Bitte Text eingeben.")
      .transform((t) => sauber(t).replaceAll("\r\n", "\n").trim())
      .pipe(z.string().max(max, `Höchstens ${max} Zeichen.`)),
  );

/** Id eines anderen Eintrags; ob es ihn gibt, prüft der Dienst oder der Fremdschlüssel. */
export const id = (fehlt = "Bitte wählen.") => z.string(fehlt).min(1, fehlt).max(100, fehlt);
export const wahlweiseId = wahlweise(id());

/** Mehrere Ids, aus Formularen als Text mit Kommas; ohne Angabe undefined. */
export const ids = z
  .preprocess((v) => (typeof v === "string" ? v.split(",").filter(Boolean) : v), z.array(id()).max(100))
  .transform((liste) => [...new Set(liste)])
  .optional();

const MENGE = "Bitte eine Zahl ab 0 angeben, z. B. 3 oder 2,5.";
const alsMenge = z.string(MENGE).transform((t, ctx) => {
  const menge = leseMenge(t);
  if (menge !== null && istSpeicherbar(menge)) return menge;
  ctx.addIssue({ code: "custom", message: MENGE });
  return z.NEVER;
});
export const menge = alsMenge;
export const wahlweiseMenge = wahlweise(alsMenge);
/** Menge zum Kaufen */
export const kaufMenge = wahlweise(alsMenge.refine((m) => Number(m) > 0, "Bitte mehr als 0 angeben."));

/** Änderung einer Menge, z. B. „-1“ */
export const aenderung = z.string(MENGE).regex(/^-?\d{1,9}(\.\d{1,3})?$/, MENGE);

export const tag = wahlweise(
  z.string("Bitte ein Datum angeben.").transform((t, ctx) => {
    const datum = alsDatum(t);
    if (datum && t >= "1900-01-01" && t <= "2200-12-31") return datum;
    ctx.addIssue({ code: "custom", message: "Bitte ein gültiges Datum angeben." });
    return z.NEVER;
  }),
);

export const cent = wahlweise(
  z.string("Bitte einen Betrag angeben.").transform((t, ctx) => {
    const wert = leseCent(t);
    if (wert !== null) return wert;
    ctx.addIssue({ code: "custom", message: "Bitte einen Betrag angeben, z. B. 12,50." });
    return z.NEVER;
  }),
);

export const tage = wahlweise(
  z
    .string("Bitte eine ganze Zahl angeben.")
    .regex(/^\s*\d{1,4}\s*$/, "Bitte ganze Tage von 0 bis 9999 angeben.")
    .transform(Number),
);

/** Nur http und https: Ein Link mit `javascript:` würde beim Anklicken ausgeführt. */
export const link = wahlweise(
  z.string("Bitte eine Adresse angeben.").transform((t, ctx) => {
    const roh = sauber(t).trim();
    const adresse = /^[a-z][a-z0-9+.-]*:/i.test(roh) ? roh : `https://${roh}`;
    if (/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(adresse) && URL.canParse(adresse) && adresse.length <= 2000) return adresse;
    ctx.addIssue({ code: "custom", message: "Bitte eine Internetadresse angeben, z. B. https://beispiel.de." });
    return z.NEVER;
  }),
);

export const symbol = wahlweise(z.string().refine(istSymbolName, "Dieses Symbol gibt es nicht."));
export const farbe = wahlweise(z.string().refine(istFarbName, "Diese Farbe gibt es nicht."));

/** Ortsschlüssel (src/lib/ort.ts); „“ heißt „kein Ort“. */
export const ort = z.string("Bitte einen Ort wählen.").transform((t, ctx) => {
  if (t === "") return null;
  const ziel = leseOrt(t);
  if (ziel) return ziel;
  ctx.addIssue({ code: "custom", message: "Diesen Ort gibt es nicht." });
  return z.NEVER;
});
