"use server";

import { revalidatePath } from "next/cache";

import { vereisGebruiker } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isRokenConceptId, leesRokenConceptFormulier, type RokenConceptBewaarResultaat, type RokenConceptWisResultaat } from "@/lib/roken-concept";
import { schrijfRokenConcept, verwijderRokenConcept } from "@/lib/roken-concept-opslag";

export async function bewaar105Concept(id: string | null, invoer: unknown): Promise<RokenConceptBewaarResultaat> {
  const gebruiker = await vereisGebruiker();
  if (id !== null && !isRokenConceptId(id)) return { fout: "Dit 105-concept is niet beschikbaar." } as const;
  const formulier = leesRokenConceptFormulier(invoer);
  if (!formulier) return { fout: "Controleer de ingevoerde gegevens van het 105-concept." } as const;
  try {
    const resultaat = await schrijfRokenConcept(prisma, gebruiker.id, id, formulier);
    if ("concept" in resultaat) revalidatePath("/inspecties");
    return resultaat;
  } catch {
    return { fout: "Het 105-concept kon niet worden opgeslagen. Uw invoer is nog zichtbaar; probeer opnieuw." } as const;
  }
}

export async function wis105Concept(id: string): Promise<RokenConceptWisResultaat> {
  const gebruiker = await vereisGebruiker();
  if (!isRokenConceptId(id)) return { fout: "Dit 105-concept is niet beschikbaar." } as const;
  try {
    if (!await verwijderRokenConcept(prisma, gebruiker.id, id)) return { fout: "Dit 105-concept is niet meer beschikbaar." };
    revalidatePath("/inspecties");
    return { gewist: true };
  } catch {
    return { fout: "Het 105-concept kon niet worden gewist. Probeer opnieuw." } as const;
  }
}
