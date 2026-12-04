import { Prisma } from "@/app/generated/prisma/client";

import { FOTO_ID_PATROON, MAX_DOSSIERFOTOS } from "./afstapping-fotos";

export async function schrijfAfstappingFotovolgorde(
  transactie: Prisma.TransactionClient,
  afstappingId: string,
  gebruikerId: string,
  fotoIds: string[],
): Promise<{ fout: string } | undefined> {
  if (!Array.isArray(fotoIds) || fotoIds.length > MAX_DOSSIERFOTOS ||
    fotoIds.some((id) => typeof id !== "string" || !FOTO_ID_PATROON.test(id)) ||
    new Set(fotoIds).size !== fotoIds.length) {
    return { fout: "Ongeldige fotovolgorde." };
  }

  // Gebruik hetzelfde dossierslot als bij uploads en verwijderen van foto’s.
  const eigenaar = await transactie.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Afstapping"
    WHERE id = ${afstappingId} AND "gebruikerId" = ${gebruikerId} AND "verwijderdOp" IS NULL
    FOR UPDATE
  `;
  if (!eigenaar.length) return { fout: "Afstapping niet gevonden." };

  const bewaard = await transactie.afstappingFoto.findMany({
    where: { afstappingId, categorie: "DOSSIER" },
    select: { id: true, volgorde: true },
    orderBy: { volgorde: "asc" },
  });
  const bekendeIds = new Set(bewaard.map(({ id }) => id));
  if (bewaard.length !== fotoIds.length || fotoIds.some((id) => !bekendeIds.has(id))) {
    return { fout: "De fotolijst is intussen gewijzigd, mogelijk in een ander tabblad." };
  }

  // Hergebruik bestaande posities; nieuwe uploads belanden nog steeds achteraan.
  const rijen = fotoIds.flatMap((id, index) => id === bewaard[index].id
    ? []
    : [Prisma.sql`(${id}::text, ${bewaard[index].volgorde}::int)`]);
  if (rijen.length) {
    await transactie.$executeRaw`
      UPDATE "AfstappingFoto" AS foto
      SET volgorde = positie.volgorde
      FROM (VALUES ${Prisma.join(rijen)}) AS positie(id, volgorde)
      WHERE foto.id = positie.id AND foto."afstappingId" = ${afstappingId} AND foto.categorie = 'DOSSIER'
    `;
  }
}
