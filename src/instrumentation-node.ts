import { pruefeAnmeldungBeimStart, pruefeUmgebungBeimStart } from "@/server/umgebung";

try {
  pruefeUmgebungBeimStart();
  pruefeAnmeldungBeimStart();
} catch (fehler) {
  console.error(`\nStart abgebrochen: ${(fehler as Error).message}\n`);
  process.exit(1);
}
