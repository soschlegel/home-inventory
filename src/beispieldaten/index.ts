// `npm run beispieldaten`: füllt die Entwicklungs-Datenbank mit einem Beispiel-Haushalt.

try {
  process.loadEnvFile();
} catch {
  // keine .env
}

export {};

const { darfBeispieldaten, spieleBeispieldatenEin } = await import("@/server/beispieldaten");
if (!darfBeispieldaten(process.env.DATABASE_URL)) {
  console.error("Beispieldaten nur gegen eine Datenbank, deren Name auf _dev endet (DATABASE_URL).");
  process.exit(1);
}
const { db } = await import("@/server/db");
const zahlen = await spieleBeispieldatenEin();
console.log(`Beispieldaten stehen: ${zahlen.raeume} Räume, ${zahlen.lagerorte} Lagerorte, ${zahlen.gegenstaende} Gegenstände, ${zahlen.exemplare} Exemplare, ${zahlen.anhaenge} Fotos und Dokumente.`);
await db.$disconnect();
