BEGIN;

ALTER TABLE "Afstapping" RENAME COLUMN "gewijzigOp" TO "gewijzigdOp";
ALTER INDEX "Afstapping_gebruikerId_gewijzigOp_idx" RENAME TO "Afstapping_gebruikerId_gewijzigdOp_idx";

ALTER TABLE "Afstapping"
    ADD COLUMN "ongevalsomschrijving" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "arbeidsmiddelMerkType" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "arbeidsmiddelSerienummer" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "omgevingscheck" JSONB NOT NULL DEFAULT '{}',
    ADD COLUMN "werkgeverGeinformeerd" BOOLEAN NOT NULL DEFAULT false;

CREATE TYPE "AfstappingFotoCategorie" AS ENUM ('DOSSIER', 'ARBEIDSMIDDEL', 'IDENTIFICATIEPLAATJE');

CREATE TABLE "AfstappingFoto" (
    "id" TEXT NOT NULL,
    "afstappingId" TEXT NOT NULL,
    "categorie" "AfstappingFotoCategorie" NOT NULL,
    "volgorde" SERIAL NOT NULL,
    "omschrijving" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    CONSTRAINT "AfstappingFoto_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AfstappingFoto_afstappingId_fkey" FOREIGN KEY ("afstappingId")
        REFERENCES "Afstapping"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AfstappingFoto_afstappingId_volgorde_idx" ON "AfstappingFoto"("afstappingId", "volgorde");

-- Alleen de afgeschermde serververbinding mag deze tabellen gebruiken.
ALTER TABLE "Afstapping" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AfstappingFoto" ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE "Afstapping", "AfstappingFoto" FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON SEQUENCE "AfstappingFoto_volgorde_seq" FROM PUBLIC, anon, authenticated;

COMMIT;
