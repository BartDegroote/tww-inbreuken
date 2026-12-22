import { Prisma } from "@/app/generated/prisma/client";

import { FOTO_ID_PATROON, leesFotoMarkeringen, leesFotoPijlen, MAX_DOSSIERFOTOS, type AfstappingFoto } from "./afstapping-fotos";
import { geldigeFotoRotatie } from "./foto-rotatie";

export function geldigeFotovolgorde(ids: unknown): ids is string[] {
  return Array.isArray(ids) && ids.length <= MAX_DOSSIERFOTOS &&
    ids.every((id) => typeof id === "string" && FOTO_ID_PATROON.test(id)) &&
    new Set(ids).size === ids.length;
}

export class FotovolgordeFout extends Error {}

export function voegFotovolgordeSamen<T extends { id: string }>(zichtbaar: string[], bewaard: T[]) {
  const bewaardeIds = new Set(bewaard.map(({ id }) => id));
  const ontbrekendeIndex = zichtbaar.findIndex((id) => !bewaardeIds.has(id));
  if (ontbrekendeIndex !== -1) {
    throw new FotovolgordeFout(`Foto ${ontbrekendeIndex + 1} staat niet meer in het bewaarde dossier. Voeg die foto opnieuw toe of haal ze uit deze lijst en sla opnieuw op.`);
  }
  const gekozen = new Set(zichtbaar);
  const extra = bewaard.filter(({ id }) => !gekozen.has(id));
  return { ids: [...zichtbaar, ...extra.map(({ id }) => id)], extra };
}

// Alleen aanroepen nadat de transactie het actieve, eigen fotodossier heeft vergrendeld.
export async function schrijfLosseFotovolgorde(transactie: Prisma.TransactionClient, afstappingId: string, ids: string[]): Promise<AfstappingFoto[]> {
  const bewaard = await transactie.afstappingFoto.findMany({
    where: { afstappingId, categorie: "DOSSIER" },
    select: { id: true, volgorde: true, categorie: true, omschrijving: true, markeringen: true, pijlen: true, rotatie: true },
    orderBy: [{ volgorde: "asc" }, { id: "asc" }],
  });
  const samen = voegFotovolgordeSamen(ids, bewaard);
  await schrijfPosities(transactie, afstappingId, samen.ids, bewaard);
  return samen.extra.map(({ id, categorie, omschrijving, markeringen, pijlen, rotatie }) => ({
    id, categorie, omschrijving, markeringen: leesFotoMarkeringen(markeringen) ?? [], pijlen: leesFotoPijlen(pijlen) ?? [],
    ...(geldigeFotoRotatie(rotatie) && { rotatie }),
  }));
}

export async function schrijfAfstappingFotovolgorde(
  transactie: Prisma.TransactionClient,
  afstappingId: string,
  gebruikerId: string,
  fotoIds: string[],
): Promise<{ fout: string } | undefined> {
  if (!geldigeFotovolgorde(fotoIds)) {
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

  await schrijfPosities(transactie, afstappingId, fotoIds, bewaard);
}

async function schrijfPosities(
  transactie: Prisma.TransactionClient, afstappingId: string, fotoIds: string[], bewaard: { id: string; volgorde: number }[],
) {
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
