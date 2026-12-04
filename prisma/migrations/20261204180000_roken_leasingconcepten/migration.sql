BEGIN;

CREATE TABLE "RokenConcept" (
    "id" TEXT NOT NULL,
    "gebruikerId" TEXT NOT NULL,
    "flow" TEXT NOT NULL,
    "nummerplaat" TEXT NOT NULL,
    "formulier" JSONB NOT NULL,
    "aangemaaktOp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gewijzigdOp" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RokenConcept_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RokenConcept_gebruikerId_fkey" FOREIGN KEY ("gebruikerId") REFERENCES "Gebruiker"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "RokenConcept_gebruikerId_flow_nummerplaat_key" ON "RokenConcept"("gebruikerId", "flow", "nummerplaat");
CREATE INDEX "RokenConcept_gebruikerId_gewijzigdOp_idx" ON "RokenConcept"("gebruikerId", "gewijzigdOp");

-- De app raadpleegt deze tabel alleen via haar eigen serververbinding.
ALTER TABLE "RokenConcept" ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE "RokenConcept" FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
