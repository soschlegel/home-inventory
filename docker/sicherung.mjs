// Sicherung von Datenbank und Dateien (Dienst „backup“) und das Zurückspielen. Aufruf im Container: sicherung <befehl>, siehe HILFE.
//
// Aufbau des Ziels (/sicherung):
//   <Datum>_<Zeit>/datenbank.dump   pg_dump, eigenes Format
//   <Datum>_<Zeit>/sicherung.json   Zeitpunkt, Anzahlen, Prüfsummen aller Dateien, auf die diese Datenbank verweist
//   dateien/<2 Zeichen>/<sha256>    Fotos und Dokumente, je Inhalt einmal für alle Sicherungen
//
// Zueinander passend: Dateien ändern sich nie, sie kommen nur dazu oder verschwinden. Kopiert wird vor dem Dump und danach noch einmal,
// was er nennt. Eine Sicherung gilt erst, wenn ihr Ordner den endgültigen Namen trägt; erst danach fallen alte weg.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { chown, mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const ZIEL = process.env.SICHERUNG_ZIEL ?? "/sicherung";
const DATEN = process.env.DATA_DIR ?? "/daten";
const GESUND = "/tmp/sicherung-gesund";
const SPERRE = "/tmp/sicherung-laeuft";
/** Legt die App vor neuen Migrationen an (docker/start.sh) und wartet, bis die Datei nach einer gelungenen Sicherung verschwindet. */
const BITTE = join(DATEN, ".sicherung-bitte");
/** Nutzer von App und Worker (Dockerfile) */
const APP_UID = 1001;
const STUNDE = 3_600_000;
const NAME = /^\d{4}-\d{2}-\d{2}_\d{6}$/;
const UNFERTIG = ".unfertig-";
/** So viele Sicherungen mit Inhalt bleiben immer, egal wie alt. */
const MINDESTENS = 3;

const HILFE = `Befehle:
  sicherung liste                      vorhandene Sicherungen
  sicherung jetzt                      sofort sichern
  sicherung wiederherstellen <name>    Sicherung einspielen („neueste“ oder ein Name aus der Liste); vorher app und worker anhalten
      --ohne-vorsicherung              den jetzigen Stand nicht vorher sichern`;

const log = (...text) => console.log("[sicherung]", ...text);

/** Fehler mit verständlicher Meldung, ohne Stapel */
class Abbruch extends Error {}
/** Die Datenbank ist leer, es gibt aber eine Sicherung mit Inhalt. */
class LeerFehler extends Abbruch {}
/** Die Datenbank ist gesichert, aber es fehlen Dateien. Ein neuer Versuch ändert daran nichts. */
class DateienFehlen extends Abbruch {}

/** Eigene Meldungen und Fehler des Systems (z. B. Datenträger voll) in einer Zeile, alles andere mit Stapel. */
function meldung(fehler) {
  if (fehler?.code === "ENOSPC") return "Am Ziel der Sicherung ist kein Platz mehr.";
  return fehler instanceof Abbruch || fehler?.code ? fehler.message : fehler;
}

// ---- reine Funktionen (src/betrieb.test.ts) ----

/** Sicherungen, die wegfallen: älter als `tage`, aber nie die neuesten mit Inhalt. */
export function veraltet(sicherungen, tage, jetzt) {
  const mitInhalt = sicherungen.filter((s) => !s.leer && !s.halb).sort((a, b) => b.zeit - a.zeit).slice(0, MINDESTENS);
  return sicherungen.filter((s) => jetzt - s.zeit > tage * 24 * STUNDE && !mitInhalt.includes(s));
}

/** Prüfsummen aus der Ausgabe von `pg_restore --data-only --table=Anhang`. */
export function hashesAusDump(sql) {
  const zeilen = sql.split("\n");
  const kopf = zeilen.findIndex((z) => /^COPY \S*"Anhang" \(/.test(z));
  if (kopf < 0) throw new Abbruch("Im Dump fehlt die Tabelle Anhang.");
  const spalte = zeilen[kopf].slice(zeilen[kopf].indexOf("(") + 1, zeilen[kopf].lastIndexOf(")")).split(", ").indexOf("sha256");
  const ende = zeilen.indexOf("\\.", kopf);
  if (spalte < 0 || ende < 0) throw new Abbruch("Die Tabelle Anhang im Dump ist unvollständig.");
  const hashes = zeilen.slice(kopf + 1, ende).map((z) => z.split("\t")[spalte]);
  if (!hashes.every((h) => /^[0-9a-f]{64}$/.test(h))) throw new Abbruch("Unerwartete Prüfsumme im Dump.");
  return [...new Set(hashes)].sort();
}

/** Aufbewahrung in Tagen; Unsinn zählt als Vorgabe, damit nie versehentlich alles wegfällt. */
export const aufbewahrung = (wert) => (/^[1-9]\d{0,4}$/.test(wert?.trim() ?? "") ? Number(wert) : 30);

export function stempel(zeit) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "medium" }).format(zeit).replace(" ", "_").replaceAll(":", "");
}

// ---- Werkzeuge ----

/** Führt ein Programm aus und liefert seine Ausgabe; Fehlercode oder Zeitüberschreitung werfen. */
function fuehre(programm, ...argumente) {
  return new Promise((fertig, scheitert) => {
    const kind = spawn(programm, argumente, { stdio: ["ignore", "pipe", "pipe"], timeout: STUNDE });
    const aus = [];
    let fehler = "";
    kind.stdout.on("data", (d) => aus.push(d));
    kind.stderr.on("data", (d) => (fehler = (fehler + d).slice(-2000)));
    kind.on("error", scheitert);
    kind.on("close", (code) => (code === 0 ? fertig(Buffer.concat(aus).toString("utf8")) : scheitert(new Abbruch(`${programm} fehlgeschlagen (${code ?? "Zeitüberschreitung"}): ${fehler.trim()}`))));
  });
}
const frage = async (sql) => (await fuehre("psql", "-AtqX", "-v", "ON_ERROR_STOP=1", "-c", sql)).trim();

const sha256 = (inhalt) => createHash("sha256").update(inhalt).digest("hex");
const dateiIn = (ordner, hash) => join(ordner, hash.slice(0, 2), hash);
const LAGER = join(ZIEL, "dateien");
const ORIGINALE = join(DATEN, "files");

async function schreibe(pfad, inhalt) {
  const datei = await open(pfad, "w", 0o600);
  try {
    await datei.writeFile(inhalt);
    await datei.sync();
  } finally {
    await datei.close();
  }
}

/** Prüfsummen aller Dateien eines Ordners; angefangene zählen nicht. */
async function hashesIn(ordner) {
  const eintraege = await readdir(ordner, { recursive: true }).catch((f) => (f.code === "ENOENT" ? [] : Promise.reject(f)));
  return new Set(eintraege.map((e) => basename(e)).filter((n) => /^[0-9a-f]{64}$/.test(n)));
}

/** Kopiert eine Datei, wenn ihr Inhalt zur Prüfsumme passt. */
async function kopiere(von, nach, hash, uid) {
  const inhalt = await readFile(dateiIn(von, hash)).catch((f) => (f.code === "ENOENT" ? null : Promise.reject(f)));
  if (!inhalt || sha256(inhalt) !== hash) return false;
  const ziel = dateiIn(nach, hash);
  await mkdir(dirname(ziel), { recursive: true });
  await schreibe(`${ziel}.neu`, inhalt);
  if (uid !== undefined) for (const p of [nach, dirname(ziel), `${ziel}.neu`]) await chown(p, uid, uid);
  await rename(`${ziel}.neu`, ziel);
  return true;
}

/** Fertige Sicherungen, neueste zuerst. */
async function liste() {
  const namen = (await readdir(ZIEL)).filter((n) => NAME.test(n)).sort().reverse();
  return Promise.all(
    namen.map(async (name) => {
      const angaben = await readFile(join(ZIEL, name, "sicherung.json"), "utf8").then(JSON.parse).catch(() => null);
      if (!angaben) return { name, zeit: (await stat(join(ZIEL, name))).mtimeMs, leer: true, unlesbar: true };
      const { raeume, gegenstaende, dateien } = angaben;
      return { ...angaben, name, zeit: Date.parse(angaben.erstellt), leer: raeume + gegenstaende + dateien.length === 0 };
    }),
  );
}

async function mitSperre(arbeit) {
  const nimm = () => writeFile(SPERRE, String(process.pid), { flag: "wx" });
  try {
    await nimm();
  } catch {
    const pid = Number(await readFile(SPERRE, "utf8").catch(() => "0"));
    let lebt = false;
    try {
      lebt = pid > 0 && process.kill(pid, 0);
    } catch {
      // Rest eines abgebrochenen Laufs
    }
    if (lebt) throw new Abbruch("Es läuft gerade eine andere Sicherung oder Wiederherstellung. Bitte gleich noch einmal versuchen.");
    await rm(SPERRE, { force: true });
    await nimm();
  }
  try {
    return await arbeit();
  } finally {
    await rm(SPERRE, { force: true });
  }
}

async function raeumeUnfertige() {
  for (const n of await readdir(ZIEL)) if (n.startsWith(UNFERTIG)) await rm(join(ZIEL, n), { recursive: true, force: true });
}

// ---- Sichern ----

/** Liefert den Namen der neuen Sicherung oder null, wenn die Datenbank noch keine Tabellen hat. */
async function sichere({ aufraeumen = true } = {}) {
  await mkdir(LAGER, { recursive: true });
  await raeumeUnfertige();
  if ((await frage(`SELECT to_regclass('public."Anhang"') IS NOT NULL`)) !== "t") return null;

  let jetzt = new Date();
  // Zwei Sicherungen in derselben Sekunde (auch in der doppelten Stunde im Herbst) bekämen denselben Namen.
  const vergeben = new Set(await readdir(ZIEL));
  while (vergeben.has(stempel(jetzt))) {
    await new Promise((weiter) => setTimeout(weiter, 1000));
    jetzt = new Date();
  }
  const name = stempel(jetzt);
  const ordner = join(ZIEL, UNFERTIG + name);
  await mkdir(ordner);
  try {
    const lager = await hashesIn(LAGER);
    for (const hash of await hashesIn(ORIGINALE)) if (!lager.has(hash) && (await kopiere(ORIGINALE, LAGER, hash))) lager.add(hash);

    // Halb migriert: aufheben, aber „neueste“ überspringt sie, sonst käme der kaputte Stand zurück.
    const halb = (await frage(`SELECT to_regclass('_prisma_migrations') IS NOT NULL`)) === "t" && (await frage("SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL")) !== "0";
    const dump = join(ordner, "datenbank.dump");
    await fuehre("pg_dump", "--format=custom", "--no-owner", `--file=${dump}`);
    // Einmal ganz lesen: So fällt ein beschädigter Dump jetzt auf und nicht beim Zurückspielen.
    await fuehre("pg_restore", "--file=/dev/null", dump);
    const dateien = hashesAusDump(await fuehre("pg_restore", "--data-only", "--table=Anhang", "--file=-", dump));
    const originale = await hashesIn(ORIGINALE);
    const fehlend = [];
    for (const hash of dateien) if (!lager.has(hash) && !(await kopiere(ORIGINALE, LAGER, hash))) fehlend.push(hash);
    const nurHier = dateien.filter((h) => !originale.has(h) && !fehlend.includes(h)).length;

    const [raeume, gegenstaende] = (await frage(`SELECT (SELECT count(*) FROM "Raum"), (SELECT count(*) FROM "Gegenstand")`)).split("|").map(Number);
    if (raeume + gegenstaende + dateien.length === 0 && (await liste()).some((s) => !s.leer)) {
      throw new LeerFehler("Die Datenbank ist leer, frühere Sicherungen sind es nicht. Es wird nichts gesichert und nichts gelöscht. Daten zurückholen: sicherung wiederherstellen neueste");
    }
    await schreibe(join(ordner, "sicherung.json"), JSON.stringify({ erstellt: jetzt.toISOString(), raeume, gegenstaende, halb, fehlend, dateien }));
    await rename(ordner, join(ZIEL, name));
    log(`${name}: ${gegenstaende} Gegenstände, ${dateien.length} Dateien, Datenbank ${Math.ceil((await stat(join(ZIEL, name, "datenbank.dump"))).size / 1024)} KB.`);
    if (nurHier > 0) log(`WARNUNG: ${nurHier} Dateien fehlen im Datenordner, liegen aber in der Sicherung. Zurückholen: sicherung wiederherstellen ${name}`);
    if (aufraeumen) await raeumeAuf(jetzt.getTime());
    if (fehlend.length > 0) throw new DateienFehlen(`${name} ist gespeichert, aber ${fehlend.length} Dateien fehlen im Datenordner oder sind beschädigt: ${fehlend.slice(0, 5).join(", ")}`);
    return name;
  } finally {
    await rm(ordner, { recursive: true, force: true });
  }
}

async function raeumeAuf(jetzt) {
  for (const { name } of veraltet(await liste(), aufbewahrung(process.env.BACKUP_KEEP_DAYS), jetzt)) {
    await rename(join(ZIEL, name), join(ZIEL, UNFERTIG + name));
    log(`${name} gelöscht (Aufbewahrung abgelaufen).`);
  }
  await raeumeUnfertige();
  const bleiben = await liste();
  if (bleiben.some((s) => s.unlesbar)) return log("WARNUNG: Eine Sicherung ist unlesbar, darum bleiben alle Dateien liegen.");
  const gebraucht = new Set(bleiben.flatMap((s) => s.dateien));
  for (const hash of await hashesIn(LAGER)) if (!gebraucht.has(hash)) await rm(dateiIn(LAGER, hash), { force: true });
}

/** Sichert und hält am Zustand des Containers fest, ob es geklappt hat. */
async function sichereMitZustand() {
  try {
    const name = await mitSperre(() => sichere());
    await writeFile(GESUND, "");
    return name;
  } catch (fehler) {
    await rm(GESUND, { force: true });
    throw fehler;
  }
}

const gebeten = () => stat(BITTE).then(() => true, () => false);

/** Sichert beim Start, danach täglich und auf Bitte der App; bei einem Fehler oder leerer Datenbank nach 15 Minuten wieder, auf Bitte jede Minute. */
async function dienst() {
  await rm(GESUND, { force: true });
  // Ein neues Volume gehört zunächst root; App und Worker schreiben als eigener Nutzer.
  if ((await stat(DATEN)).uid === 0) await chown(DATEN, APP_UID, APP_UID);
  let zuletzt = 0;
  let bald = false;
  for (; ; await new Promise((weiter) => setTimeout(weiter, 2000))) {
    const bitte = await gebeten();
    const seit = Date.now() - zuletzt;
    if (bitte ? bald && seit < 60_000 : seit < (bald ? STUNDE / 4 : 24 * STUNDE)) continue;
    zuletzt = Date.now();
    bald = false;
    try {
      if (!(await sichereMitZustand())) {
        log("Die Datenbank ist noch leer, es gibt nichts zu sichern.");
        bald = true;
      }
      if (bitte) await rm(BITTE, { force: true });
    } catch (fehler) {
      bald = !(fehler instanceof DateienFehlen);
      console.error("[sicherung] FEHLER:", meldung(fehler));
      // Der Stand der Datenbank liegt vor; fehlende Dateien sollen keine Aktualisierung aufhalten.
      if (bitte && !bald) await rm(BITTE, { force: true });
    }
  }
}

// ---- Wiederherstellen ----

async function stelleWiederHer(gewuenscht, vorsicherung) {
  const alle = await liste();
  const quelle = gewuenscht === "neueste" ? alle.find((s) => !s.leer && !s.halb) : alle.find((s) => s.name === gewuenscht);
  if (!quelle || quelle.unlesbar) throw new Abbruch(`Diese Sicherung gibt es nicht oder sie ist unlesbar: ${gewuenscht ?? "(kein Name)"}. Vorhandene zeigt „sicherung liste“.`);
  const dump = join(ZIEL, quelle.name, "datenbank.dump");
  const offen = Number(await frage("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() AND backend_type = 'client backend'"));
  if (offen > 0) throw new Abbruch("Die Datenbank ist noch in Benutzung. Zuerst die Container app und worker anhalten.");

  log(`${quelle.name} prüfen …`);
  await fuehre("pg_restore", "--file=/dev/null", dump);
  const erwartet = quelle.dateien.filter((h) => !quelle.fehlend.includes(h));
  for (const hash of erwartet) {
    const inhalt = await readFile(dateiIn(LAGER, hash)).catch(() => null);
    if (!inhalt || sha256(inhalt) !== hash) throw new Abbruch(`Eine Datei der Sicherung fehlt oder ist beschädigt: ${hash}. Nichts wurde geändert.`);
  }

  if (vorsicherung) {
    try {
      // Ohne Aufräumen: Es könnte gerade die Sicherung treffen, die zurückkommen soll.
      const davor = await sichere({ aufraeumen: false });
      if (davor) log(`Der bisherige Stand liegt in ${davor}.`);
    } catch (fehler) {
      if (!(fehler instanceof LeerFehler)) throw new Abbruch(`Der jetzige Stand ließ sich nicht vollständig sichern: ${fehler.message}\nTrotzdem weiter: denselben Befehl mit --ohne-vorsicherung`);
    }
  }

  // Zuerst die Dateien: Überzählige schaden nicht, scheitert danach die Datenbank, ist nichts verloren.
  for (const hash of erwartet) {
    const da = await readFile(dateiIn(ORIGINALE, hash)).catch(() => null);
    if (!da || sha256(da) !== hash) await kopiere(LAGER, ORIGINALE, hash, APP_UID);
  }
  const ordner = join(ZIEL, `${UNFERTIG}einspielen`);
  await mkdir(ordner, { recursive: true });
  try {
    // Alles oder nichts in einer Transaktion. Das ganze Schema, weil neuere Tabellen sonst stehen blieben.
    const leeren = join(ordner, "leeren.sql");
    const sql = join(ordner, "datenbank.sql");
    await schreibe(leeren, "DROP SCHEMA public CASCADE;\nCREATE SCHEMA public;\n");
    await fuehre("pg_restore", "--no-owner", `--file=${sql}`, dump);
    await fuehre("psql", "-qX", "-v", "ON_ERROR_STOP=1", "--single-transaction", "-o", "/dev/null", "-f", leeren, "-f", sql);
  } finally {
    await rm(ordner, { recursive: true, force: true });
  }
  await writeFile(GESUND, "");
  log(`${quelle.name} ist eingespielt: ${quelle.gegenstaende} Gegenstände, ${erwartet.length} Dateien. Jetzt app und worker starten.`);
}

// ---- Aufruf ----

async function haupt([befehl, ...rest]) {
  process.umask(0o077);
  if (befehl === "dienst") return dienst();
  if (befehl === "jetzt") return void (await sichereMitZustand());
  if (befehl === "liste") {
    const alle = await liste();
    for (const s of alle) console.log(s.unlesbar ? `${s.name}  unlesbar` : `${s.name}  ${s.gegenstaende} Gegenstände, ${s.dateien.length} Dateien${s.fehlend.length > 0 ? `, ${s.fehlend.length} fehlen` : ""}${s.halb ? ", Migration gescheitert" : ""}`);
    if (alle.length === 0) console.log("Noch keine Sicherung.");
    return;
  }
  if (befehl === "wiederherstellen") return mitSperre(() => stelleWiederHer(rest.find((r) => !r.startsWith("--")), !rest.includes("--ohne-vorsicherung")));
  console.log(HILFE);
  process.exitCode = befehl ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  haupt(process.argv.slice(2)).catch((fehler) => {
    console.error("[sicherung] FEHLER:", meldung(fehler));
    process.exit(1);
  });
}
