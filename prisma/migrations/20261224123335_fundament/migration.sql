-- CreateEnum
CREATE TYPE "Rolle" AS ENUM ('VIEWER', 'EDITOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "Kanal" AS ENUM ('WEB', 'SYSTEM');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('OFFEN', 'LAEUFT', 'FERTIG', 'FEHLER');

-- CreateEnum
CREATE TYPE "KiStatus" AS ENUM ('KEINE', 'LAEUFT', 'FERTIG', 'FEHLER');

-- CreateEnum
CREATE TYPE "Zustand" AS ENUM ('NEU', 'GUT', 'ABGENUTZT', 'DEFEKT');

-- CreateEnum
CREATE TYPE "SchlagwortHerkunft" AS ENUM ('HAND', 'KI');

-- CreateEnum
CREATE TYPE "AnhangArt" AS ENUM ('FOTO', 'ANLEITUNG', 'RECHNUNG', 'SONSTIGES');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "emailVerified" TIMESTAMP(3),
    "image" TEXT,
    "rolle" "Rolle" NOT NULL DEFAULT 'VIEWER',
    "letzteAnmeldungAm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("sessionToken")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "zeitpunkt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nutzerId" TEXT,
    "kanal" "Kanal" NOT NULL,
    "aktion" TEXT NOT NULL,
    "objektArt" TEXT NOT NULL,
    "objektId" TEXT NOT NULL,
    "details" JSONB,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Job" (
    "id" TEXT NOT NULL,
    "typ" TEXT NOT NULL,
    "nutzlast" JSONB NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'OFFEN',
    "versuche" INTEGER NOT NULL DEFAULT 0,
    "naechsterVersuchAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gesperrtBis" TIMESTAMP(3),
    "fehler" TEXT,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Standort" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "reihenfolge" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Standort_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Raum" (
    "id" TEXT NOT NULL,
    "standortId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "etage" TEXT,
    "symbol" TEXT,
    "notiz" TEXT,
    "reihenfolge" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Raum_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LagerortArt" (
    "id" TEXT NOT NULL,
    "schluessel" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT,
    "farbe" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LagerortArt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lagerort" (
    "id" TEXT NOT NULL,
    "raumId" TEXT NOT NULL,
    "elternId" TEXT,
    "artId" TEXT,
    "name" TEXT NOT NULL,
    "beschreibung" TEXT,
    "kennung" TEXT NOT NULL,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lagerort_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Einheit" (
    "id" TEXT NOT NULL,
    "schluessel" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Einheit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Artikelgruppe" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mindestbestand" DECIMAL(12,3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Artikelgruppe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Gegenstand" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "beschreibung" TEXT,
    "barcode" TEXT,
    "einheitId" TEXT NOT NULL,
    "gruppeId" TEXT,
    "mindestbestand" DECIMAL(12,3),
    "ablaufVorwarnTage" INTEGER,
    "link" TEXT,
    "notiz" TEXT,
    "kiStatus" "KiStatus" NOT NULL DEFAULT 'KEINE',
    "kiErgebnis" JSONB,
    "kiAuswerter" TEXT,
    "kiFehler" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Gegenstand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Exemplar" (
    "id" TEXT NOT NULL,
    "gegenstandId" TEXT NOT NULL,
    "menge" DECIMAL(12,3) NOT NULL DEFAULT 1,
    "zustand" "Zustand",
    "seriennummer" TEXT,
    "kaufdatum" DATE,
    "kaufpreisCent" INTEGER,
    "kauflink" TEXT,
    "garantieBis" DATE,
    "ablaufAm" DATE,
    "notiz" TEXT,
    "ausgebuchtAm" TIMESTAMP(3),
    "lagerortId" TEXT,
    "raumId" TEXT,
    "beiNutzerId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Exemplar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Schlagwort" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "farbe" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Schlagwort_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GegenstandSchlagwort" (
    "gegenstandId" TEXT NOT NULL,
    "schlagwortId" TEXT NOT NULL,
    "herkunft" "SchlagwortHerkunft" NOT NULL DEFAULT 'HAND',
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GegenstandSchlagwort_pkey" PRIMARY KEY ("gegenstandId","schlagwortId")
);

-- CreateTable
CREATE TABLE "Anhang" (
    "id" TEXT NOT NULL,
    "art" "AnhangArt" NOT NULL,
    "gegenstandId" TEXT,
    "exemplarId" TEXT,
    "lagerortId" TEXT,
    "titel" TEXT,
    "dateiname" TEXT NOT NULL,
    "mimeTyp" TEXT NOT NULL,
    "groesse" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "text" TEXT,
    "hauptfoto" BOOLEAN NOT NULL DEFAULT false,
    "reihenfolge" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Anhang_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Verleih" (
    "id" TEXT NOT NULL,
    "exemplarId" TEXT NOT NULL,
    "an" TEXT NOT NULL,
    "verliehenAm" DATE NOT NULL,
    "rueckgabeGeplant" DATE,
    "zurueckAm" DATE,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Verleih_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expires_idx" ON "Session"("expires");

-- CreateIndex
CREATE INDEX "AuditLog_zeitpunkt_idx" ON "AuditLog"("zeitpunkt");

-- CreateIndex
CREATE INDEX "AuditLog_objektArt_objektId_idx" ON "AuditLog"("objektArt", "objektId");

-- CreateIndex
CREATE INDEX "AuditLog_nutzerId_idx" ON "AuditLog"("nutzerId");

-- CreateIndex
CREATE INDEX "Job_status_naechsterVersuchAm_idx" ON "Job"("status", "naechsterVersuchAm");

-- CreateIndex
CREATE INDEX "Job_typ_erstelltAm_idx" ON "Job"("typ", "erstelltAm");

-- CreateIndex
CREATE INDEX "Raum_standortId_reihenfolge_idx" ON "Raum"("standortId", "reihenfolge");

-- CreateIndex
CREATE UNIQUE INDEX "LagerortArt_schluessel_key" ON "LagerortArt"("schluessel");

-- CreateIndex
CREATE UNIQUE INDEX "Lagerort_kennung_key" ON "Lagerort"("kennung");

-- CreateIndex
CREATE INDEX "Lagerort_raumId_idx" ON "Lagerort"("raumId");

-- CreateIndex
CREATE INDEX "Lagerort_elternId_idx" ON "Lagerort"("elternId");

-- CreateIndex
CREATE INDEX "Lagerort_artId_idx" ON "Lagerort"("artId");

-- CreateIndex
CREATE UNIQUE INDEX "Lagerort_id_raumId_key" ON "Lagerort"("id", "raumId");

-- CreateIndex
CREATE UNIQUE INDEX "Einheit_schluessel_key" ON "Einheit"("schluessel");

-- CreateIndex
CREATE INDEX "Gegenstand_name_idx" ON "Gegenstand"("name");

-- CreateIndex
CREATE INDEX "Gegenstand_barcode_idx" ON "Gegenstand"("barcode");

-- CreateIndex
CREATE INDEX "Gegenstand_einheitId_idx" ON "Gegenstand"("einheitId");

-- CreateIndex
CREATE INDEX "Gegenstand_gruppeId_idx" ON "Gegenstand"("gruppeId");

-- CreateIndex
CREATE INDEX "Gegenstand_erstelltAm_idx" ON "Gegenstand"("erstelltAm");

-- CreateIndex
CREATE INDEX "Exemplar_gegenstandId_idx" ON "Exemplar"("gegenstandId");

-- CreateIndex
CREATE INDEX "Exemplar_lagerortId_idx" ON "Exemplar"("lagerortId");

-- CreateIndex
CREATE INDEX "Exemplar_raumId_idx" ON "Exemplar"("raumId");

-- CreateIndex
CREATE INDEX "Exemplar_beiNutzerId_idx" ON "Exemplar"("beiNutzerId");

-- CreateIndex
CREATE INDEX "Exemplar_ablaufAm_idx" ON "Exemplar"("ablaufAm");

-- CreateIndex
CREATE INDEX "GegenstandSchlagwort_schlagwortId_idx" ON "GegenstandSchlagwort"("schlagwortId");

-- CreateIndex
CREATE INDEX "Anhang_gegenstandId_idx" ON "Anhang"("gegenstandId");

-- CreateIndex
CREATE INDEX "Anhang_exemplarId_idx" ON "Anhang"("exemplarId");

-- CreateIndex
CREATE INDEX "Anhang_lagerortId_idx" ON "Anhang"("lagerortId");

-- CreateIndex
CREATE INDEX "Anhang_sha256_idx" ON "Anhang"("sha256");

-- CreateIndex
CREATE INDEX "Verleih_exemplarId_idx" ON "Verleih"("exemplarId");

-- CreateIndex
CREATE INDEX "Verleih_rueckgabeGeplant_idx" ON "Verleih"("rueckgabeGeplant");

-- CreateIndex
CREATE UNIQUE INDEX "Verleih_offen_key" ON "Verleih"("exemplarId") WHERE ("zurueckAm" IS NULL);

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Raum" ADD CONSTRAINT "Raum_standortId_fkey" FOREIGN KEY ("standortId") REFERENCES "Standort"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lagerort" ADD CONSTRAINT "Lagerort_raumId_fkey" FOREIGN KEY ("raumId") REFERENCES "Raum"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lagerort" ADD CONSTRAINT "Lagerort_elternId_raumId_fkey" FOREIGN KEY ("elternId", "raumId") REFERENCES "Lagerort"("id", "raumId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lagerort" ADD CONSTRAINT "Lagerort_artId_fkey" FOREIGN KEY ("artId") REFERENCES "LagerortArt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Gegenstand" ADD CONSTRAINT "Gegenstand_einheitId_fkey" FOREIGN KEY ("einheitId") REFERENCES "Einheit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Gegenstand" ADD CONSTRAINT "Gegenstand_gruppeId_fkey" FOREIGN KEY ("gruppeId") REFERENCES "Artikelgruppe"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exemplar" ADD CONSTRAINT "Exemplar_gegenstandId_fkey" FOREIGN KEY ("gegenstandId") REFERENCES "Gegenstand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exemplar" ADD CONSTRAINT "Exemplar_lagerortId_fkey" FOREIGN KEY ("lagerortId") REFERENCES "Lagerort"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exemplar" ADD CONSTRAINT "Exemplar_raumId_fkey" FOREIGN KEY ("raumId") REFERENCES "Raum"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exemplar" ADD CONSTRAINT "Exemplar_beiNutzerId_fkey" FOREIGN KEY ("beiNutzerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GegenstandSchlagwort" ADD CONSTRAINT "GegenstandSchlagwort_gegenstandId_fkey" FOREIGN KEY ("gegenstandId") REFERENCES "Gegenstand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GegenstandSchlagwort" ADD CONSTRAINT "GegenstandSchlagwort_schlagwortId_fkey" FOREIGN KEY ("schlagwortId") REFERENCES "Schlagwort"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Anhang" ADD CONSTRAINT "Anhang_gegenstandId_fkey" FOREIGN KEY ("gegenstandId") REFERENCES "Gegenstand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Anhang" ADD CONSTRAINT "Anhang_exemplarId_fkey" FOREIGN KEY ("exemplarId") REFERENCES "Exemplar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Anhang" ADD CONSTRAINT "Anhang_lagerortId_fkey" FOREIGN KEY ("lagerortId") REFERENCES "Lagerort"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Verleih" ADD CONSTRAINT "Verleih_exemplarId_fkey" FOREIGN KEY ("exemplarId") REFERENCES "Exemplar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Von Hand ergänzt: Prisma kennt weder CHECK-Bedingungen noch Indizes auf Ausdrücke.
-- ---------------------------------------------------------------------------

-- Namen eindeutig ohne Groß/Klein
CREATE UNIQUE INDEX "Artikelgruppe_name_ohne_gross_klein_key" ON "Artikelgruppe" (lower("name"));
CREATE UNIQUE INDEX "Schlagwort_name_ohne_gross_klein_key" ON "Schlagwort" (lower("name"));

-- Orte
ALTER TABLE "Lagerort" ADD CONSTRAINT "Lagerort_nicht_in_sich_selbst" CHECK ("elternId" <> "id");
ALTER TABLE "Lagerort" ADD CONSTRAINT "Lagerort_kennung_form" CHECK ("kennung" ~ '^[A-Z0-9]{6}$');

-- Bestand
ALTER TABLE "Exemplar" ADD CONSTRAINT "Exemplar_hoechstens_ein_ort" CHECK (num_nonnulls("lagerortId", "raumId", "beiNutzerId") <= 1);
ALTER TABLE "Exemplar" ADD CONSTRAINT "Exemplar_menge_nicht_negativ" CHECK ("menge" >= 0);
ALTER TABLE "Exemplar" ADD CONSTRAINT "Exemplar_kaufpreis_nicht_negativ" CHECK ("kaufpreisCent" >= 0);
ALTER TABLE "Gegenstand" ADD CONSTRAINT "Gegenstand_mindestbestand_nicht_negativ" CHECK ("mindestbestand" >= 0);
ALTER TABLE "Gegenstand" ADD CONSTRAINT "Gegenstand_vorwarntage_nicht_negativ" CHECK ("ablaufVorwarnTage" >= 0);
ALTER TABLE "Artikelgruppe" ADD CONSTRAINT "Artikelgruppe_mindestbestand_nicht_negativ" CHECK ("mindestbestand" >= 0);

-- Anhänge
ALTER TABLE "Anhang" ADD CONSTRAINT "Anhang_genau_ein_ort" CHECK (num_nonnulls("gegenstandId", "exemplarId", "lagerortId") = 1);
ALTER TABLE "Anhang" ADD CONSTRAINT "Anhang_groesse_nicht_negativ" CHECK ("groesse" >= 0);

-- Verleih
ALTER TABLE "Verleih" ADD CONSTRAINT "Verleih_zurueck_nicht_vor_beginn" CHECK ("zurueckAm" >= "verliehenAm");

-- Anfangsbestand (feste Ids; die Datenbank-Tests spielen alles ab dieser Zeile nach dem Leeren wieder ein)
INSERT INTO "Standort" ("id", "name", "geaendertAm") VALUES ('standort-zuhause', 'Zuhause', now());

INSERT INTO "Einheit" ("id", "schluessel", "name", "geaendertAm") VALUES
  ('einheit-stueck', 'stueck', 'Stück', now()),
  ('einheit-packung', 'packung', 'Packung', now()),
  ('einheit-paar', 'paar', 'Paar', now()),
  ('einheit-set', 'set', 'Set', now()),
  ('einheit-dose', 'dose', 'Dose', now()),
  ('einheit-flasche', 'flasche', 'Flasche', now()),
  ('einheit-rolle', 'rolle', 'Rolle', now()),
  ('einheit-g', 'g', 'g', now()),
  ('einheit-kg', 'kg', 'kg', now()),
  ('einheit-ml', 'ml', 'ml', now()),
  ('einheit-l', 'l', 'l', now()),
  ('einheit-m', 'm', 'm', now()),
  ('einheit-cm', 'cm', 'cm', now());

INSERT INTO "LagerortArt" ("id", "schluessel", "name", "symbol", "farbe", "geaendertAm") VALUES
  ('art-schrank', 'schrank', 'Schrank', 'wardrobe', 'braun', now()),
  ('art-regal', 'regal', 'Regal', 'shelving-unit', 'blau', now()),
  ('art-fach', 'fach', 'Fach', 'rows-3', 'tuerkis', now()),
  ('art-schublade', 'schublade', 'Schublade', 'inbox', 'violett', now()),
  ('art-kiste', 'kiste', 'Kiste', 'package', 'orange', now()),
  ('art-sonstiges', 'sonstiges', 'Sonstiges', 'box', 'grau', now());
