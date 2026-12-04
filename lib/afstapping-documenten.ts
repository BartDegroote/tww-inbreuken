export const MAX_AFSTAPPING_DOCUMENTEN = 100;
export const MAX_DOCUMENTNAAM = 250;

export type AfstappingDocument = {
  id: string;
  naam: string;
  ondernemingId: string;
};

export function leesAfstappingDocumenten(waarde: unknown): AfstappingDocument[] {
  if (!Array.isArray(waarde)) return [];
  return waarde.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const { id, naam, ondernemingId } = item as Record<string, unknown>;
    if (typeof id !== "string" || typeof naam !== "string" || typeof ondernemingId !== "string") return [];
    return [{ id, naam, ondernemingId }];
  });
}

export function valideerAfstappingDocumenten(
  waarde: unknown,
  ondernemingIds: ReadonlySet<string>,
): { documenten: AfstappingDocument[] } | { fout: string } {
  if (!Array.isArray(waarde)) return { fout: "Controleer de lijst met ontvangen documenten." };
  if (waarde.length > MAX_AFSTAPPING_DOCUMENTEN) {
    return { fout: `Je kunt maximaal ${MAX_AFSTAPPING_DOCUMENTEN} ontvangen documenten noteren.` };
  }
  const gelezen = leesAfstappingDocumenten(waarde);
  if (gelezen.length !== waarde.length) return { fout: "Controleer de lijst met ontvangen documenten." };

  const ids = new Set<string>();
  const documenten: AfstappingDocument[] = [];
  for (const [index, document] of gelezen.entries()) {
    const naam = document.naam.trim();
    const { id, ondernemingId } = document;
    if (!naam && !ondernemingId) continue;
    if (!naam) return { fout: `Document ${index + 1}: vul de naam van het document in.` };
    if (!ondernemingIds.has(ondernemingId)) return { fout: `Document ${index + 1}: kies de onderneming waarvan je het ontving.` };
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id) || ids.has(id) || naam.length > MAX_DOCUMENTNAAM) {
      return { fout: `Document ${index + 1}: controleer de documentnaam.` };
    }
    ids.add(id);
    documenten.push({ id, naam, ondernemingId });
  }
  return { documenten };
}
