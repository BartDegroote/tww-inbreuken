export const MAX_AFSTAPPING_ONDERNEMINGEN = 50;
export const ANDERE_HOEDANIGHEDEN = [
  ["WERKGEVER_LOCATIE", "Werkgever locatie ongeval"],
  ["AANNEMER", "Aannemer"],
  ["ONDERAANNEMER", "Onderaannemer"],
  ["UITZENDBUREAU", "Uitzendbureau"],
] as const;

export type AndereHoedanigheid = (typeof ANDERE_HOEDANIGHEDEN)[number][0] | "";
export type AfstappingOnderneming = {
  id: string;
  naam: string;
  zetelAdres: string;
  kbo: string;
  contactgegevens: string;
  werkgeverSlachtoffer: boolean;
  andereHoedanigheid: AndereHoedanigheid;
};

function isAndereHoedanigheid(waarde: unknown): waarde is AndereHoedanigheid {
  return waarde === "" || ANDERE_HOEDANIGHEDEN.some(([code]) => waarde === code);
}

export function leesAfstappingOndernemingen(waarde: unknown): AfstappingOnderneming[] {
  if (!Array.isArray(waarde)) return [];
  return waarde.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { id, naam, zetelAdres, kbo, contactgegevens, werkgeverSlachtoffer, andereHoedanigheid } = item;
    if (
      typeof id !== "string" || typeof naam !== "string" || typeof zetelAdres !== "string" ||
      typeof kbo !== "string" || typeof contactgegevens !== "string" ||
      typeof werkgeverSlachtoffer !== "boolean" || !isAndereHoedanigheid(andereHoedanigheid)
    ) return [];
    return [{ id, naam, zetelAdres, kbo, contactgegevens, werkgeverSlachtoffer, andereHoedanigheid }];
  });
}

export function formatteerAfstappingKbo(waarde: string): string {
  const cijfers = waarde.replace(/[^0-9]/g, "");
  return [cijfers.slice(0, 4), cijfers.slice(4, 7), cijfers.slice(7)].filter(Boolean).join(".");
}

function normaliseerKbo(waarde: string): string | null {
  if (!/^[0-9.\s]+$/.test(waarde)) return null;
  const cijfers = waarde.replace(/[^0-9]/g, "");
  if (!/^[01][0-9]{9}$/.test(cijfers)) return null;
  return 97 - Number(cijfers.slice(0, 8)) % 97 === Number(cijfers.slice(8)) ? cijfers : null;
}

export function valideerAfstappingOndernemingen(waarde: unknown): { ondernemingen: AfstappingOnderneming[] } | { fout: string } {
  const gelezen = leesAfstappingOndernemingen(waarde);
  if (!Array.isArray(waarde) || gelezen.length !== waarde.length || gelezen.length > MAX_AFSTAPPING_ONDERNEMINGEN) {
    return { fout: "Controleer de lijst met betrokken ondernemingen." };
  }
  const ondernemingen: AfstappingOnderneming[] = [];
  const ids = new Set<string>();
  const nummers = new Set<string>();
  for (const [index, item] of gelezen.entries()) {
    const naam = item.naam.trim();
    const zetelAdres = item.zetelAdres.trim();
    const contactgegevens = item.contactgegevens.trim();
    if (!naam && !zetelAdres && !item.kbo.trim() && !contactgegevens && !item.werkgeverSlachtoffer && !item.andereHoedanigheid) continue;

    const prefix = naam ? `Onderneming ${index + 1} (${naam})` : `Onderneming ${index + 1}`;
    const kbo = normaliseerKbo(item.kbo.trim());
    if (!naam || !zetelAdres || !kbo) return { fout: `${prefix}: vul een naam, het adres van de maatschappelijke zetel en een geldig KBO-nummer in.` };
    if (!item.werkgeverSlachtoffer && !item.andereHoedanigheid) return { fout: `${prefix}: kies minstens één hoedanigheid.` };
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(item.id) || ids.has(item.id) || naam.length > 200 || zetelAdres.length > 300 || contactgegevens.length > 1000) {
      return { fout: `${prefix}: controleer de ingevoerde gegevens.` };
    }
    if (nummers.has(kbo)) return { fout: `${prefix}: dit KBO-nummer is al toegevoegd. Duid beide hoedanigheden bij dezelfde onderneming aan.` };
    ids.add(item.id);
    nummers.add(kbo);
    ondernemingen.push({ ...item, naam, zetelAdres, contactgegevens, kbo });
  }
  return { ondernemingen };
}
