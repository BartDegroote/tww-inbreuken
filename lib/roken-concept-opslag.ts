import { Prisma } from "@/app/generated/prisma/client";
import {
  leesRokenConceptFormulier,
  rokenConceptKenmerken,
  type RokenConceptBewaarResultaat,
  type RokenConceptFormulier,
  type RokenConceptGeopend,
  type RokenConceptSamenvatting,
} from "./roken-concept";

type Databank = Pick<Prisma.TransactionClient, "rokenConcept">;
const samenvatting = { id: true, flow: true, nummerplaat: true } as const;

export function lijstRokenConcepten(db: Databank, gebruikerId: string): Promise<(RokenConceptSamenvatting & { gewijzigdOp: Date })[]> {
  return db.rokenConcept.findMany({ where: { gebruikerId }, select: { ...samenvatting, gewijzigdOp: true }, orderBy: { gewijzigdOp: "desc" } });
}

export async function leesRokenConcept(db: Databank, gebruikerId: string, id: string): Promise<RokenConceptGeopend | null> {
  const resultaat = await db.rokenConcept.findUnique({
    where: { id, gebruikerId },
    select: { ...samenvatting, formulier: true },
  });
  if (!resultaat) return null;
  const formulier = leesRokenConceptFormulier(resultaat.formulier);
  return formulier ? { ...resultaat, formulier } : null;
}

export async function schrijfRokenConcept(db: Databank, gebruikerId: string, id: string | null, formulier: RokenConceptFormulier): Promise<RokenConceptBewaarResultaat> {
  const kenmerken = rokenConceptKenmerken(formulier);
  if ("fout" in kenmerken) return { fout: kenmerken.fout } as const;
  const data = { ...kenmerken, formulier };

  try {
    const concept = id
      ? await db.rokenConcept.update({ where: { id, gebruikerId }, data, select: samenvatting })
      : await db.rokenConcept.create({ data: { ...data, gebruikerId }, select: samenvatting });
    return { concept } as const;
  } catch (fout) {
    if (fout instanceof Prisma.PrismaClientKnownRequestError) {
      if (fout.code === "P2025") return { fout: "Dit 105-concept is niet meer beschikbaar." } as const;
      if (fout.code === "P2002") {
        const bestaand = await db.rokenConcept.findUnique({
          where: { gebruikerId_flow_nummerplaat: { gebruikerId, ...kenmerken } },
          select: { id: true },
        });
        return { fout: "Er bestaat al een 105-concept voor dit flownummer en deze nummerplaat.", bestaandId: bestaand?.id } as const;
      }
    }
    throw fout;
  }
}

export async function verwijderRokenConcept(db: Databank, gebruikerId: string, id: string) {
  const resultaat = await db.rokenConcept.deleteMany({ where: { id, gebruikerId } });
  return resultaat.count === 1;
}
