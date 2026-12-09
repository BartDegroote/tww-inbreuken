import type { Prisma } from "@/app/generated/prisma/client";
import { schrijfFotoOpslag, type normaliseerFotoOpslag } from "./afstapping-foto-opslag";
import type { FotodossierBasis } from "./fotodossier";

type FotodossierOpslag = {
  id: string;
  gebruikerId: string;
  aanmaken: boolean;
  basis: FotodossierBasis;
  fotoOpslag: NonNullable<ReturnType<typeof normaliseerFotoOpslag>>;
};

export async function schrijfLosFotodossier(transactie: Prisma.TransactionClient, { id, gebruikerId, aanmaken, basis, fotoOpslag }: FotodossierOpslag): Promise<boolean> {
  const { adres, datum: afstappingsdatum, flow } = basis;
  const gegevens = { adres, afstappingsdatum, flow };
  const resultaat = await transactie.afstapping.updateMany({
    where: { id, gebruikerId, losFotodossier: true, verwijderdOp: null }, data: gegevens,
  });
  if (!resultaat.count) {
    if (!aanmaken) return false;
    // De client hergebruikt dezelfde ID bij een onderbroken antwoord.
    const nieuw = await transactie.afstapping.createMany({
      data: { id, gebruikerId, losFotodossier: true, onderneming: "", ...gegevens }, skipDuplicates: true,
    });
    if (!nieuw.count) return false;
  }
  await schrijfFotoOpslag(transactie, id, fotoOpslag, true);
  return true;
}
