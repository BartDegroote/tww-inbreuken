BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- Zonder nieuwe positie behouden bestaande foto’s hun aanmaakvolgorde.
ALTER TABLE "InspectieFoto" ADD COLUMN "volgorde" INTEGER;
ALTER TABLE "AndereOpmerkingFoto" ADD COLUMN "volgorde" INTEGER;
-- De originele fotobestanden blijven ongewijzigd.
ALTER TABLE "AfstappingFoto" ADD COLUMN "rotatie" INTEGER NOT NULL DEFAULT 0
  CHECK ("rotatie" BETWEEN 0 AND 3);

COMMIT;
