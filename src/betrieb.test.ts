// Vertrag der Betriebsdateien: Was App, Worker und Sicherung lesen, steht in Compose, in der Vorlage und in der Anleitung.

import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { aufbewahrung, hashesAusDump, stempel, veraltet } from "../docker/sicherung.mjs";

const lies = (pfad: string) => readFileSync(join(process.cwd(), pfad), "utf8");
const compose = lies("docker-compose.yml");
const vorlage = lies("stack.env.example");
const start = lies("docker/start.sh");
const workflow = lies(".github/workflows/images.yml");
const doku = lies("docs/betrieb.md") + lies("README.md");

const PFLICHT = ["DB_PASSWORD", "AUTH_URL", "AUTH_SECRET", "ADMIN_EMAILS"];
/** Setzt das Image selbst, Next.js oder start.sh; APP_URL gilt nur in der Entwicklung. */
const NICHT_IM_STACK = ["NODE_ENV", "NEXT_RUNTIME", "APP_URL", "DATA_DIR", "DATABASE_URL"];

const dienst = (name: string) => new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  \\w+:\\n|\\n\\w)`).exec(compose)?.[1] ?? "";
const composeVariablen = [...new Set([...compose.matchAll(/\$\{([A-Z_]+)/g)].map((t) => t[1]))];

it("nennt keine echten Adressen: Das Repository ist öffentlich", () => {
  const erlaubt = /^(localhost|127\.0\.0\.1|hub\.docker\.com|github\.com|console\.cloud\.google\.com|([\w-]+\.)*example(\.\w+)?)$/;
  for (const datei of [...readdirSync(join(process.cwd(), "docs")).map((d) => `docs/${d}`), "README.md", "AGENTS.md", "CHANGELOG.md", ".env.example", "stack.env.example", "docker-compose.yml"]) {
    const text = lies(datei);
    const namen = [...text.matchAll(/https?:\/\/([\w.-]+)|[\w.+-]+@([\w-]+(?:\.[\w-]+)*\.[a-z]{2,})/g)].map((t) => t[1] ?? t[2]);
    expect(namen.filter((n) => !erlaubt.test(n)), datei).toEqual([]);
    expect(text.match(/\b(?:192\.168|10\.\d+|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+\b/g), datei).toBeNull();
  }
});

describe("Variablen", () => {
  const quellen = readdirSync(join(process.cwd(), "src"), { recursive: true, encoding: "utf8" })
    .map((d) => d.replaceAll("\\", "/"))
    .filter((d) => /\.tsx?$/.test(d) && !/\.test\.ts$|^generated\/|^beispieldaten\/|^server\/test-/.test(d))
    .map((d) => lies(`src/${d}`))
    .join("\n");
  const gelesen = [...new Set([...quellen.matchAll(/process\.env\.([A-Z_]+)|"((?:AUTH|ADMIN)_[A-Z_]+)"/g)].map((t) => t[1] ?? t[2]))];

  it("alles, was die App liest, reicht Compose durch", () => {
    expect(gelesen).toEqual(expect.arrayContaining(["AUTH_SECRET", "AUTH_OIDC_NAME", "ADMIN_EMAILS", "DATABASE_URL"]));
    for (const name of gelesen.filter((n) => !NICHT_IM_STACK.includes(n))) expect(dienst("app"), name).toContain(`${name}: \${${name}`);
    expect(start).toContain("export DATABASE_URL");
    expect(lies("Dockerfile")).toContain("DATA_DIR=/daten");
  });

  it("jede Variable aus Compose steht in Vorlage und Doku, und umgekehrt", () => {
    const inVorlage = [...vorlage.matchAll(/^#?([A-Z_]+)=/gm)].map((t) => t[1]);
    expect(inVorlage.sort()).toEqual([...composeVariablen].sort());
    for (const name of composeVariablen) expect(doku, name).toContain(`\`${name}`);
  });

  it("die Vorlage enthält keine echten Werte", () => {
    for (const name of ["DB_PASSWORD", "AUTH_SECRET", "ADMIN_EMAILS", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET"]) expect(vorlage).toMatch(new RegExp(`^${name}=$`, "m"));
    expect(vorlage).toMatch(/^AUTH_URL=https:\/\/\S+\.example\.de$/m);
  });

  it("ohne Pflichtangabe bricht Compose mit Meldung ab", () => {
    for (const name of PFLICHT) expect(compose, name).toContain(`\${${name}:?${name} fehlt (`);
  });

  it("der Worker bekommt keine Anmeldeangaben", () => {
    expect(dienst("worker")).toContain('command: ["worker"]');
    expect(dienst("worker")).not.toMatch(/AUTH_|ADMIN_/);
    expect(lies("src/worker/index.ts")).not.toContain("pruefeAnmeldungBeimStart");
  });
});

describe("docker-compose.yml", () => {
  it("baut nichts, braucht keine Dateien aus dem Repository und lässt die alte Datenbank in Ruhe", () => {
    expect(compose).not.toMatch(/^\s*build:|^\s*-\s*["']?\.{1,2}\//m);
    expect(compose).not.toContain("postgres_data");
    expect(dienst("db")).not.toContain("ports:");
  });

  // Ohne Docker (nur auf Entwicklungsrechnern denkbar) entfällt die Prüfung; auf GitHub ist es da.
  const docker = spawnSync("docker", ["compose", "version"]).status === 0;
  it.skipIf(!docker)("ist gültig", () => {
    const env = { ...process.env, ...Object.fromEntries(composeVariablen.map((n) => [n, undefined])), ...Object.fromEntries(PFLICHT.map((n) => [n, "x"])) };
    const pruefe = (umgebung: NodeJS.ProcessEnv) => spawnSync("docker", ["compose", "--env-file", "stack.env.example", "-f", "docker-compose.yml", "config", "--quiet"], { env: umgebung, encoding: "utf8" });
    expect(pruefe(env)).toMatchObject({ status: 0, stderr: "" });
    expect(pruefe({ ...env, AUTH_SECRET: "" }).stderr).toContain("AUTH_SECRET fehlt");
  });
});

describe("Workflow", () => {
  it("Rechte nur je Job, Actions auf voller SHA, hochgeladen wird nur auf main", () => {
    expect(workflow).toMatch(/^permissions: \{\}$/m);
    for (const [, action] of workflow.matchAll(/uses: (\S+)/g)) expect(action).toMatch(/@[0-9a-f]{40}$/);
    expect(workflow).toMatch(/hochladen:[\s\S]*needs: \[pruefen, tests, bau\]\s+if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/);
  });

  it("Watchtower aktualisiert App, Worker und Sicherung, nie die Datenbank", () => {
    expect(dienst("db")).toContain('watchtower.enable: "false"');
    expect(/x-image: &image\n([\s\S]*?)\n\n/.exec(compose)?.[1]).toContain('watchtower.enable: "true"');
    for (const name of ["backup", "app", "worker"]) expect(dienst(name)).not.toMatch(/labels:/);
  });

  it("lädt das Image hoch, das Compose erwartet", () => {
    const [, image] = /IMAGE: (\S+)/.exec(workflow) ?? [];
    expect(compose).toContain(`\${IMAGE:-${image}}:\${IMAGE_TAG:-latest}`);
  });
});

describe("Sicherung", () => {
  const TAG = 86_400_000;
  const s = (alter: number, leer = false) => ({ name: `vor ${alter}`, zeit: -alter * TAG, leer });
  const namen = (liste: { name: string }[]) => liste.map((e) => e.name);

  it("löscht nur Abgelaufenes und behält immer die neuesten drei mit Inhalt", () => {
    expect(namen(veraltet([s(0), s(1), s(2), s(29), s(31), s(400)], 30, 0))).toEqual(["vor 31", "vor 400"]);
    // Nach Wochen ohne gelungene Sicherung bleibt der letzte gute Stand, auch wenn leere nachkommen.
    expect(namen(veraltet([s(0, true), s(1, true), s(2, true), s(40), s(50), s(60), s(70), s(80, true)], 30, 0))).toEqual(["vor 70", "vor 80"]);
  });

  it("zählt Stände mit gescheiterter Migration nicht zu den guten", () => {
    const halb = [40, 41, 42].map((alter) => ({ ...s(alter), halb: true }));
    expect(namen(veraltet([...halb, s(50), s(60), s(70)], 30, 0))).toEqual(["vor 40", "vor 41", "vor 42"]);
  });

  it("unsinnige Aufbewahrung zählt als 30 Tage", () => {
    expect(["7", "", "0", "-1", "abc", undefined, "1.5"].map((w) => aufbewahrung(w))).toEqual([7, 30, 30, 30, 30, 30, 30]);
  });

  it("liest die Prüfsummen aus der Spalte sha256 des Dumps, nicht aus Texten", () => {
    const [a, b, fremd] = ["a", "b", "c"].map((z) => z.repeat(64));
    const dump = (zeilen: string[]) => ['COPY public."Anhang" (id, titel, sha256, "dateiName") FROM stdin;', ...zeilen, "\\.", ""].join("\n");
    expect(hashesAusDump(dump([`1\t${fremd}\t${b}\tx`, `2\t\\N\t${a}\ty`, `3\t\\N\t${a}\tz`]))).toEqual([a, b]);
    expect(hashesAusDump(dump([]))).toEqual([]);
    expect(() => hashesAusDump("")).toThrow("Anhang");
    expect(() => hashesAusDump(dump([`1\t\\N\t${a}\tx`]).replace("\\.", ""))).toThrow("unvollständig");
    expect(() => hashesAusDump(dump(["1\t\\N\tunsinn\tx"]))).toThrow("Prüfsumme");
  });

  it("benennt nach Berliner Zeit", () => expect(stempel(new Date("2026-07-01T22:30:05Z"))).toBe("2026-07-02_003005"));
});
