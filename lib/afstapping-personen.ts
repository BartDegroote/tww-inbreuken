export type Aanspreking = "HEER" | "MEVROUW" | "";
export type AfstappingPersoon = {
  id: string;
  aanspreking: Aanspreking;
  naam: string; // Bestaande dossiers hebben één ongesplitst naamveld.
  voornaam: string;
  achternaam: string;
  functie: string;
  ondernemingId: string;
};

export function leesAfstappingPersonen(waarde: unknown): AfstappingPersoon[] {
  if (!Array.isArray(waarde)) return [];
  return waarde.flatMap((persoon, index) => {
    if (!persoon || typeof persoon !== "object") return [];
    const tekst = (veld: string) => typeof persoon[veld] === "string" ? persoon[veld] as string : "";
    return [{
      id: tekst("id") || `persoon-${index + 1}`,
      aanspreking: persoon.aanspreking === "HEER" || persoon.aanspreking === "MEVROUW" ? persoon.aanspreking as Aanspreking : "",
      naam: tekst("naam"),
      voornaam: tekst("voornaam"),
      achternaam: tekst("achternaam"),
      functie: tekst("functie"),
      ondernemingId: tekst("ondernemingId"),
    }];
  });
}

export function formatteerNaamVoorAfstappingExport(persoon: AfstappingPersoon): string {
  return persoon.achternaam
    ? [persoon.voornaam, persoon.achternaam.toLocaleUpperCase("nl-BE")].filter(Boolean).join(" ")
    : persoon.naam;
}

export function valideerAfstappingPersonen(waarde: unknown, ondernemingIds: ReadonlySet<string>): { personen: AfstappingPersoon[] } | { fout: string } {
  const gelezen = leesAfstappingPersonen(waarde);
  if (!Array.isArray(waarde) || gelezen.length !== waarde.length || gelezen.length > 50) return { fout: "Je kunt maximaal 50 personen toevoegen." };
  const personen: AfstappingPersoon[] = [];
  const ids = new Set<string>();

  for (const [index, item] of gelezen.entries()) {
    const voornaam = item.voornaam.trim();
    const achternaam = item.achternaam.trim();
    const naam = item.naam.trim();
    const functie = item.functie.trim();
    if (!voornaam && !achternaam && !naam && !item.aanspreking && !functie && !item.ondernemingId) continue;

    const gebruiktAparteVelden = Boolean(voornaam || achternaam || !naam);
    if (!item.aanspreking || !functie || (gebruiktAparteVelden && (!voornaam || !achternaam))) {
      return { fout: `Persoon ${index + 1}: vul aanspreking, naam en functie in.` };
    }
    if ([voornaam, achternaam, naam, functie].some((tekst) => tekst.length > 150) || ids.has(item.id)) {
      return { fout: `Persoon ${index + 1}: controleer de ingevoerde gegevens.` };
    }
    if (item.ondernemingId && !ondernemingIds.has(item.ondernemingId)) {
      return { fout: `Persoon ${index + 1}: kies een onderneming uit dit dossier.` };
    }
    ids.add(item.id);
    personen.push({ ...item, naam: gebruiktAparteVelden ? "" : naam, voornaam, achternaam, functie });
  }
  return { personen };
}
