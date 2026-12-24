-- Anmeldung (Paket R1), rein ergänzend: Verknüpfung mit Konten bei Anbietern und freigegebene Adressen.

-- CreateTable
CREATE TABLE "Account" (
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("provider","providerAccountId")
);

-- CreateTable
CREATE TABLE "Freigabe" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "rolle" "Rolle" NOT NULL,
    "freigegebenVonId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Freigabe_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Account_userId_provider_key" ON "Account"("userId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "Freigabe_email_key" ON "Freigabe"("email");

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Von Hand ergänzt: Prisma kennt keine CHECK-Bedingungen.
ALTER TABLE "Freigabe" ADD CONSTRAINT "Freigabe_email_klein" CHECK ("email" = lower("email"));
