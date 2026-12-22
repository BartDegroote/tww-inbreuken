import type { Prisma } from "@/app/generated/prisma/client";
import { FOTO_ID_PATROON, leesFotoMarkeringen, leesFotoPijlen, MAX_DOSSIERFOTOS, MAX_FOTO_OMSCHRIJVING } from "./afstapping-fotos";
import { geldigeFotoRotatie } from "./foto-rotatie";

export function normaliseerFotoOpslag(wijzigingen: unknown, verwijderdeIds: unknown, alleenDossier = false, leegBijschriftToegestaan = false) {
  const maximum = MAX_DOSSIERFOTOS + (alleenDossier ? 0 : 2);
  if (!Array.isArray(wijzigingen) || wijzigingen.length > maximum || !Array.isArray(verwijderdeIds) || verwijderdeIds.length > maximum) return null;
  const geldigId = (id: unknown): id is string => typeof id === "string" && FOTO_ID_PATROON.test(id);
  if (!verwijderdeIds.every(geldigId) || new Set(verwijderdeIds).size !== verwijderdeIds.length) return null;

  const gezien = new Set(verwijderdeIds);
  const fotogegevens = [];
  for (const wijziging of wijzigingen) {
    if (!wijziging || typeof wijziging !== "object") return null;
    const waarde = wijziging as Record<string, unknown>;
    if (!geldigId(waarde.id) || gezien.has(waarde.id)) return null;
    gezien.add(waarde.id);
    if (waarde.omschrijving !== undefined && typeof waarde.omschrijving !== "string") return null;
    const omschrijving = waarde.omschrijving?.trim();
    if (alleenDossier && omschrijving === undefined) return null;
    if (omschrijving !== undefined &&
      ((!omschrijving && !leegBijschriftToegestaan) || omschrijving.length > MAX_FOTO_OMSCHRIJVING)) return null;
    const markeringen = leesFotoMarkeringen(waarde.markeringen);
    const pijlen = waarde.pijlen === undefined ? undefined : leesFotoPijlen(waarde.pijlen);
    const rotatie = waarde.rotatie;
    if (!markeringen || pijlen === null || (rotatie !== undefined && !geldigeFotoRotatie(rotatie))) return null;
    fotogegevens.push({ id: waarde.id, omschrijving, markeringen, pijlen, rotatie });
  }
  return { fotogegevens, verwijderdeIds };
}

export async function schrijfFotoOpslag(
  transactie: Prisma.TransactionClient, afstappingId: string,
  { fotogegevens, verwijderdeIds }: NonNullable<ReturnType<typeof normaliseerFotoOpslag>>, alleenDossier = false,
) {
  // De aanroepende transactie heeft het dossier al op eigenaar en type gecontroleerd en vergrendeld.
  if (verwijderdeIds.length) {
    await transactie.afstappingFoto.deleteMany({
      where: { afstappingId, id: { in: verwijderdeIds }, ...(alleenDossier && { categorie: "DOSSIER" }) },
    });
  }
  await Promise.all(fotogegevens.map(({ id, omschrijving, markeringen, pijlen, rotatie }) =>
    transactie.afstappingFoto.updateMany({
      where: { id, afstappingId, ...((alleenDossier || omschrijving !== undefined) && { categorie: "DOSSIER" }) },
      data: { omschrijving, markeringen, ...(pijlen !== undefined && { pijlen }), ...(rotatie !== undefined && { rotatie }) },
    }),
  ));
}
