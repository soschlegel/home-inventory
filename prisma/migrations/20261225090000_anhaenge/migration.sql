-- Fotos und Anhänge (Paket 2), rein ergänzend: Je Ort derselbe Inhalt nur einmal und höchstens ein Hauptfoto.

-- CreateIndex
CREATE UNIQUE INDEX "Anhang_gegenstandId_sha256_key" ON "Anhang"("gegenstandId", "sha256");

-- CreateIndex
CREATE UNIQUE INDEX "Anhang_exemplarId_sha256_key" ON "Anhang"("exemplarId", "sha256");

-- CreateIndex
CREATE UNIQUE INDEX "Anhang_lagerortId_sha256_key" ON "Anhang"("lagerortId", "sha256");

-- CreateIndex
CREATE UNIQUE INDEX "Anhang_hauptfoto_gegenstand_key" ON "Anhang"("gegenstandId") WHERE ("hauptfoto");

-- CreateIndex
CREATE UNIQUE INDEX "Anhang_hauptfoto_exemplar_key" ON "Anhang"("exemplarId") WHERE ("hauptfoto");

-- CreateIndex
CREATE UNIQUE INDEX "Anhang_hauptfoto_lagerort_key" ON "Anhang"("lagerortId") WHERE ("hauptfoto");

-- Von Hand ergänzt: Prisma kennt keine CHECK-Bedingungen.
ALTER TABLE "Anhang" ADD CONSTRAINT "Anhang_hauptfoto_ist_foto" CHECK (NOT "hauptfoto" OR "art" = 'FOTO');
