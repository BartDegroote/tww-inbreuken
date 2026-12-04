ALTER TABLE "Afstapping" ADD COLUMN "verwijderdOp" TIMESTAMP(3);

CREATE INDEX "Afstapping_gebruikerId_verwijderdOp_gewijzigdOp_idx"
  ON "Afstapping"("gebruikerId", "verwijderdOp", "gewijzigdOp");
