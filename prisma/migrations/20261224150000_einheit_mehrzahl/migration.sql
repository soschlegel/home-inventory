-- Mehrzahl einer Einheit für die Anzeige („3 Dosen“); leer: Einzahl und Mehrzahl sind gleich.
ALTER TABLE "Einheit" ADD COLUMN "mehrzahl" TEXT;

-- Anfangsbestand ergänzen, umbenannte Einheiten bleiben unberührt (die Datenbank-Tests spielen diese Zeilen wieder ein)
UPDATE "Einheit" SET "mehrzahl" = 'Packungen' WHERE "id" = 'einheit-packung' AND "name" = 'Packung';
UPDATE "Einheit" SET "mehrzahl" = 'Sets' WHERE "id" = 'einheit-set' AND "name" = 'Set';
UPDATE "Einheit" SET "mehrzahl" = 'Dosen' WHERE "id" = 'einheit-dose' AND "name" = 'Dose';
UPDATE "Einheit" SET "mehrzahl" = 'Flaschen' WHERE "id" = 'einheit-flasche' AND "name" = 'Flasche';
UPDATE "Einheit" SET "mehrzahl" = 'Rollen' WHERE "id" = 'einheit-rolle' AND "name" = 'Rolle';
