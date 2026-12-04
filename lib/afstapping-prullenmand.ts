import type { Prisma } from "@/app/generated/prisma/client";

export type PrullenmandOpdracht =
  | { soort: "verplaats" }
  | { soort: "herstel" | "wis"; verwijderdOp: string };

export async function verwerkAfstappingPrullenmand(
  databank: Pick<Prisma.TransactionClient, "afstapping">,
  gebruikerId: string,
  afstappingId: string,
  opdracht: PrullenmandOpdracht,
): Promise<{ gelukt: boolean }> {
  if (typeof afstappingId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(afstappingId) || !opdracht) {
    return { gelukt: false };
  }
  const identiteit = { id: afstappingId, gebruikerId };
  if (opdracht.soort === "verplaats") {
    const resultaat = await databank.afstapping.updateMany({
      where: { ...identiteit, verwijderdOp: null },
      data: { verwijderdOp: new Date(), slachtofferRrnVersleuteld: null },
    });
    return { gelukt: resultaat.count === 1 };
  }

  if ((opdracht.soort !== "herstel" && opdracht.soort !== "wis") || typeof opdracht.verwijderdOp !== "string") {
    return { gelukt: false };
  }
  const verwijderdOp = new Date(opdracht.verwijderdOp);
  if (!Number.isFinite(verwijderdOp.valueOf()) || verwijderdOp.toISOString() !== opdracht.verwijderdOp) {
    return { gelukt: false };
  }

  // De bevestiging geldt alleen voor deze versie van het dossier in de prullenmand.
  const where = { ...identiteit, verwijderdOp };
  const resultaat = opdracht.soort === "herstel"
    ? await databank.afstapping.updateMany({ where, data: { verwijderdOp: null, slachtofferRrnVersleuteld: null } })
    : await databank.afstapping.deleteMany({ where }); // De databank wist de gekoppelde foto’s mee.
  return { gelukt: resultaat.count === 1 };
}
