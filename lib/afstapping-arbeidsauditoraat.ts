export const ARBEIDSAUDITORAAT_AFDELINGEN = [
  ["GENT", "Arbeidsauditoraat Gent – afdeling Gent"],
  ["DENDERMONDE", "Arbeidsauditoraat Gent – afdeling Dendermonde"],
] as const;

export const MAX_AUDITORAAT_NAAM = 120;
const STANDAARDNAAM = "Eline BOSMAN";

export type ArbeidsauditoraatAfdeling = typeof ARBEIDSAUDITORAAT_AFDELINGEN[number][0];
export type AfstappingArbeidsauditoraat = { afdeling: ArbeidsauditoraatAfdeling | ""; naam: string };

export function isArbeidsauditoraatAfdeling(waarde: unknown): waarde is ArbeidsauditoraatAfdeling {
  return ARBEIDSAUDITORAAT_AFDELINGEN.some(([code]) => code === waarde);
}

export function labelArbeidsauditoraat(afdeling: AfstappingArbeidsauditoraat["afdeling"]): string {
  return ARBEIDSAUDITORAAT_AFDELINGEN.find(([code]) => code === afdeling)?.[1] ?? "";
}

export function valideerArbeidsauditoraat(waarde: unknown): { keuze: AfstappingArbeidsauditoraat } | { fout: string } {
  if (!waarde || typeof waarde !== "object" || !("afdeling" in waarde) || !("naam" in waarde)) {
    return { fout: "Controleer de gegevens van het arbeidsauditoraat." };
  }
  const { afdeling, naam } = waarde;
  if (afdeling !== "" && !isArbeidsauditoraatAfdeling(afdeling)) return { fout: "Kies een geldige afdeling van het arbeidsauditoraat." };
  if (typeof naam !== "string" || naam.length > MAX_AUDITORAAT_NAAM || /\p{Cc}/u.test(naam)) {
    return { fout: `Vul de naam bij Arbeidsauditoraat in op één regel, met maximaal ${MAX_AUDITORAAT_NAAM} tekens.` };
  }
  return { keuze: { afdeling, naam: naam.normalize("NFC").trim().replace(/\s+/gu, " ") } };
}

export function arbeidsauditoraatNaamopties(bewaardeNamen: readonly (string | null)[]): string[] {
  const namen = new Map([[STANDAARDNAAM.toLocaleLowerCase("nl-BE"), STANDAARDNAAM]]);
  for (const naam of bewaardeNamen) {
    const schoon = naam?.normalize("NFC").trim().replace(/\s+/gu, " ");
    if (!schoon) continue;
    const sleutel = schoon.toLocaleLowerCase("nl-BE");
    if (!namen.has(sleutel)) namen.set(sleutel, schoon);
  }
  return [...namen.values()];
}
