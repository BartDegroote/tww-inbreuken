CREATE TABLE "Afstapping" (
    "id" TEXT NOT NULL,
    "onderneming" TEXT NOT NULL,
    "adres" TEXT NOT NULL,
    "afstappingsdatum" TEXT NOT NULL,
    "flow" TEXT NOT NULL,
    "slachtofferVoornaam" TEXT,
    "slachtofferNaam" TEXT,
    "ongevalsdatum" TEXT,
    "ontmoetePersonen" JSONB NOT NULL DEFAULT '[]',
    "andereOpmerkingen" JSONB NOT NULL DEFAULT '[]',
    "gebruikerId" TEXT NOT NULL,
    "aangemaaktOp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gewijzigOp" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Afstapping_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Afstapping_gebruikerId_gewijzigOp_idx"
ON "Afstapping"("gebruikerId", "gewijzigOp");

ALTER TABLE "Afstapping"
ADD CONSTRAINT "Afstapping_gebruikerId_fkey"
FOREIGN KEY ("gebruikerId") REFERENCES "Gebruiker"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
