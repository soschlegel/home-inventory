// Einstellungen der Prisma-CLI im Image; ohne dotenv, weil alle Werte aus der Umgebung kommen.
const einstellungen = {
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "postgresql://localhost:5432/ungesetzt" },
};
export default einstellungen;
