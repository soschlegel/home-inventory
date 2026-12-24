-- Einkaufen (Paket E1), rein ergänzend: Geschäfte, Einkaufsliste, Einkäufe.

-- CreateEnum
CREATE TYPE "EinkaufStand" AS ENUM ('ENTWURF', 'GEBUCHT', 'ZURUECKGENOMMEN');

-- CreateTable
CREATE TABLE "Geschaeft" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "reihenfolge" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Geschaeft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GegenstandGeschaeft" (
    "gegenstandId" TEXT NOT NULL,
    "geschaeftId" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GegenstandGeschaeft_pkey" PRIMARY KEY ("gegenstandId","geschaeftId")
);

-- CreateTable
CREATE TABLE "Einkaufsposten" (
    "id" TEXT NOT NULL,
    "gruppeId" TEXT,
    "gegenstandId" TEXT,
    "text" TEXT,
    "vonHand" BOOLEAN NOT NULL DEFAULT false,
    "geschaeftId" TEXT,
    "menge" DECIMAL(12,3),
    "abgehakt" BOOLEAN NOT NULL DEFAULT false,
    "sorteId" TEXT,
    "hakenMenge" DECIMAL(12,3),
    "hakenGeschaeftId" TEXT,
    "hakenStand" TIMESTAMP(3),
    "hakenKennung" TEXT,
    "erledigtAm" TIMESTAMP(3),
    "einkaufId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Einkaufsposten_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Einkauf" (
    "id" TEXT NOT NULL,
    "geschaeftId" TEXT,
    "datum" DATE NOT NULL,
    "stand" "EinkaufStand" NOT NULL DEFAULT 'ENTWURF',
    "gebuchtAm" TIMESTAMP(3),
    "zurueckgenommenAm" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Einkauf_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Einkaufszeile" (
    "id" TEXT NOT NULL,
    "einkaufId" TEXT NOT NULL,
    "reihenfolge" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "gegenstandId" TEXT,
    "menge" DECIMAL(12,3),
    "lagerortId" TEXT,
    "raumId" TEXT,
    "beiNutzerId" TEXT,
    "ablaufAm" DATE,
    "postenId" TEXT,
    "postenKennung" TEXT,
    "exemplarId" TEXT,
    "neuesExemplar" BOOLEAN NOT NULL DEFAULT false,
    "mengeVorher" DECIMAL(12,3),
    "ablaufVorher" DATE,
    "versionNachher" INTEGER,

    CONSTRAINT "Einkaufszeile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GegenstandGeschaeft_geschaeftId_idx" ON "GegenstandGeschaeft"("geschaeftId");

-- CreateIndex
CREATE INDEX "Einkaufsposten_gruppeId_idx" ON "Einkaufsposten"("gruppeId");

-- CreateIndex
CREATE INDEX "Einkaufsposten_gegenstandId_idx" ON "Einkaufsposten"("gegenstandId");

-- CreateIndex
CREATE INDEX "Einkaufsposten_geschaeftId_idx" ON "Einkaufsposten"("geschaeftId");

-- CreateIndex
CREATE INDEX "Einkaufsposten_sorteId_idx" ON "Einkaufsposten"("sorteId");

-- CreateIndex
CREATE INDEX "Einkaufsposten_hakenGeschaeftId_idx" ON "Einkaufsposten"("hakenGeschaeftId");

-- CreateIndex
CREATE INDEX "Einkaufsposten_erledigtAm_idx" ON "Einkaufsposten"("erledigtAm");

-- CreateIndex
CREATE INDEX "Einkaufsposten_einkaufId_idx" ON "Einkaufsposten"("einkaufId");

-- CreateIndex
CREATE UNIQUE INDEX "Einkaufsposten_offen_gruppe_key" ON "Einkaufsposten"("gruppeId") WHERE ("erledigtAm" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "Einkaufsposten_offen_gegenstand_key" ON "Einkaufsposten"("gegenstandId") WHERE ("erledigtAm" IS NULL);

-- CreateIndex
CREATE INDEX "Einkauf_geschaeftId_idx" ON "Einkauf"("geschaeftId");

-- CreateIndex
CREATE INDEX "Einkauf_stand_datum_idx" ON "Einkauf"("stand", "datum");

-- CreateIndex
CREATE INDEX "Einkaufszeile_einkaufId_reihenfolge_idx" ON "Einkaufszeile"("einkaufId", "reihenfolge");

-- CreateIndex
CREATE INDEX "Einkaufszeile_gegenstandId_idx" ON "Einkaufszeile"("gegenstandId");

-- CreateIndex
CREATE INDEX "Einkaufszeile_lagerortId_idx" ON "Einkaufszeile"("lagerortId");

-- CreateIndex
CREATE INDEX "Einkaufszeile_raumId_idx" ON "Einkaufszeile"("raumId");

-- CreateIndex
CREATE INDEX "Einkaufszeile_beiNutzerId_idx" ON "Einkaufszeile"("beiNutzerId");

-- CreateIndex
CREATE INDEX "Einkaufszeile_postenId_idx" ON "Einkaufszeile"("postenId");

-- CreateIndex
CREATE INDEX "Einkaufszeile_exemplarId_idx" ON "Einkaufszeile"("exemplarId");

-- AddForeignKey
ALTER TABLE "GegenstandGeschaeft" ADD CONSTRAINT "GegenstandGeschaeft_gegenstandId_fkey" FOREIGN KEY ("gegenstandId") REFERENCES "Gegenstand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GegenstandGeschaeft" ADD CONSTRAINT "GegenstandGeschaeft_geschaeftId_fkey" FOREIGN KEY ("geschaeftId") REFERENCES "Geschaeft"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufsposten" ADD CONSTRAINT "Einkaufsposten_gruppeId_fkey" FOREIGN KEY ("gruppeId") REFERENCES "Artikelgruppe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufsposten" ADD CONSTRAINT "Einkaufsposten_gegenstandId_fkey" FOREIGN KEY ("gegenstandId") REFERENCES "Gegenstand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufsposten" ADD CONSTRAINT "Einkaufsposten_geschaeftId_fkey" FOREIGN KEY ("geschaeftId") REFERENCES "Geschaeft"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufsposten" ADD CONSTRAINT "Einkaufsposten_sorteId_fkey" FOREIGN KEY ("sorteId") REFERENCES "Gegenstand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufsposten" ADD CONSTRAINT "Einkaufsposten_hakenGeschaeftId_fkey" FOREIGN KEY ("hakenGeschaeftId") REFERENCES "Geschaeft"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufsposten" ADD CONSTRAINT "Einkaufsposten_einkaufId_fkey" FOREIGN KEY ("einkaufId") REFERENCES "Einkauf"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkauf" ADD CONSTRAINT "Einkauf_geschaeftId_fkey" FOREIGN KEY ("geschaeftId") REFERENCES "Geschaeft"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufszeile" ADD CONSTRAINT "Einkaufszeile_einkaufId_fkey" FOREIGN KEY ("einkaufId") REFERENCES "Einkauf"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufszeile" ADD CONSTRAINT "Einkaufszeile_gegenstandId_fkey" FOREIGN KEY ("gegenstandId") REFERENCES "Gegenstand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufszeile" ADD CONSTRAINT "Einkaufszeile_lagerortId_fkey" FOREIGN KEY ("lagerortId") REFERENCES "Lagerort"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufszeile" ADD CONSTRAINT "Einkaufszeile_raumId_fkey" FOREIGN KEY ("raumId") REFERENCES "Raum"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufszeile" ADD CONSTRAINT "Einkaufszeile_beiNutzerId_fkey" FOREIGN KEY ("beiNutzerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufszeile" ADD CONSTRAINT "Einkaufszeile_postenId_fkey" FOREIGN KEY ("postenId") REFERENCES "Einkaufsposten"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Einkaufszeile" ADD CONSTRAINT "Einkaufszeile_exemplarId_fkey" FOREIGN KEY ("exemplarId") REFERENCES "Exemplar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Von Hand ergänzt: Prisma kennt weder CHECK-Bedingungen noch Indizes auf Ausdrücke.
CREATE UNIQUE INDEX "Geschaeft_name_ohne_gross_klein_key" ON "Geschaeft" (lower("name"));
ALTER TABLE "Einkaufsposten" ADD CONSTRAINT "Einkaufsposten_genau_eines" CHECK (num_nonnulls("gruppeId", "gegenstandId", "text") = 1);
ALTER TABLE "Einkaufsposten" ADD CONSTRAINT "Einkaufsposten_mengen_positiv" CHECK ("menge" > 0 AND "hakenMenge" > 0);
ALTER TABLE "Einkaufszeile" ADD CONSTRAINT "Einkaufszeile_hoechstens_ein_ort" CHECK (num_nonnulls("lagerortId", "raumId", "beiNutzerId") <= 1);
ALTER TABLE "Einkaufszeile" ADD CONSTRAINT "Einkaufszeile_menge_positiv" CHECK ("menge" > 0);
