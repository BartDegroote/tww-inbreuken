"use server";

import { normaliseerFotoOpslag } from "@/lib/afstapping-foto-opslag";
import { FOTO_ID_PATROON, type AfstappingFoto, type AfstappingFotoWijziging } from "@/lib/afstapping-fotos";
import { FotovolgordeFout, geldigeFotovolgorde, schrijfLosseFotovolgorde } from "@/lib/afstapping-fotovolgorde";
import { vereisGebruiker } from "@/lib/auth";
import { valideerFotodossierBasis, type FotodossierBasis } from "@/lib/fotodossier";
import { schrijfLosFotodossier } from "@/lib/fotodossier-opslag";
import { prisma } from "@/lib/prisma";

export async function bewaarFotodossier(input: {
  id: string;
  basis: FotodossierBasis;
  fotoWijzigingen: AfstappingFotoWijziging[];
  verwijderdeIds: string[];
  fotoIds: string[];
}): Promise<{ fout: string } | { gelukt: true; extraFotos: AfstappingFoto[] }> {
  const gebruiker = await vereisGebruiker();
  const id = input?.id;
  if (typeof id !== "string" || !FOTO_ID_PATROON.test(id)) return { fout: "Ongeldig fotodossier." };
  const validatie = valideerFotodossierBasis(input.basis, true);
  if ("fout" in validatie) return { fout: validatie.fout };
  const fotoOpslag = normaliseerFotoOpslag(input.fotoWijzigingen, input.verwijderdeIds, true, true);
  if (!fotoOpslag) return { fout: "Controleer de foto’s, hun bijschriften en markeringen." };
  if (!geldigeFotovolgorde(input.fotoIds)) return { fout: "Ongeldige fotovolgorde." };
  try {
    const extraFotos = await prisma.$transaction(async (transactie) => {
      const gelukt = await schrijfLosFotodossier(transactie, {
        id, gebruikerId: gebruiker.id, aanmaken: false, basis: validatie.basis, fotoOpslag,
      });
      if (!gelukt) return null;
      return schrijfLosseFotovolgorde(transactie, id, input.fotoIds);
    });
    if (!extraFotos) return { fout: "Dit fotodossier is niet meer beschikbaar." };
    return { gelukt: true, extraFotos };
  } catch (error) {
    if (error instanceof FotovolgordeFout) return { fout: error.message };
    console.error("[fotodossier] Dossier opslaan mislukt.");
    return { fout: "Fotodossier niet opgeslagen. Laat dit scherm open en probeer opnieuw." };
  }
}

export async function maakFotodossierConcept(id: string, basis: FotodossierBasis): Promise<{ fout: string } | { gelukt: true }> {
  const gebruiker = await vereisGebruiker();
  if (typeof id !== "string" || !FOTO_ID_PATROON.test(id)) return { fout: "Ongeldig fotodossier." };
  const validatie = valideerFotodossierBasis(basis, true);
  if ("fout" in validatie) return { fout: validatie.fout };
  const { adres, datum, flow } = validatie.basis;
  await prisma.afstapping.createMany({
    data: { id, gebruikerId: gebruiker.id, losFotodossier: true, onderneming: "", adres, afstappingsdatum: datum, flow },
    skipDuplicates: true,
  });
  // Bij een weggevallen antwoord controleert een nieuwe poging hetzelfde dossier.
  const dossier = await prisma.afstapping.findFirst({
    where: { id, gebruikerId: gebruiker.id, losFotodossier: true, verwijderdOp: null },
    select: { id: true },
  });
  return dossier ? { gelukt: true } : { fout: "Dit fotodossier is niet meer beschikbaar." };
}
