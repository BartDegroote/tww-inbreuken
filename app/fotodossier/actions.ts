"use server";

import { revalidatePath } from "next/cache";

import { normaliseerFotoOpslag } from "@/lib/afstapping-foto-opslag";
import { FOTO_ID_PATROON, type AfstappingFotoWijziging } from "@/lib/afstapping-fotos";
import { vereisGebruiker } from "@/lib/auth";
import { valideerFotodossierBasis, type FotodossierBasis } from "@/lib/fotodossier";
import { schrijfLosFotodossier } from "@/lib/fotodossier-opslag";
import { prisma } from "@/lib/prisma";

export async function bewaarFotodossier(input: {
  id: string;
  aanmaken: boolean;
  basis: FotodossierBasis;
  fotoWijzigingen: AfstappingFotoWijziging[];
  verwijderdeIds: string[];
}): Promise<{ fout: string } | { gelukt: true }> {
  const gebruiker = await vereisGebruiker();
  const id = input?.id;
  if (typeof id !== "string" || !FOTO_ID_PATROON.test(id)) return { fout: "Ongeldig fotodossier." };
  const validatie = valideerFotodossierBasis(input.basis);
  if ("fout" in validatie) return { fout: validatie.fout };
  const fotoOpslag = normaliseerFotoOpslag(input.fotoWijzigingen, input.verwijderdeIds, true);
  if (!fotoOpslag) return { fout: "Controleer de foto’s, hun bijschriften en markeringen." };
  const gelukt = await prisma.$transaction((transactie) => schrijfLosFotodossier(transactie, {
    id, gebruikerId: gebruiker.id, aanmaken: input.aanmaken === true, basis: validatie.basis, fotoOpslag,
  }));
  if (!gelukt) return { fout: "Dit fotodossier is niet meer beschikbaar." };
  revalidatePath("/inspecties");
  return { gelukt: true };
}
