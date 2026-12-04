export const MAX_OMGEVINGSNOTITIE = 2_000;

export const OMGEVINGSFACTOREN = [
  ["verlichting", "Verlichting"],
  ["ventilatie", "Ventilatie"],
  ["temperatuur", "Temperatuur"],
  ["andere", "Andere omgevingsfactoren"],
] as const;

export type Omgevingsfactor = (typeof OMGEVINGSFACTOREN)[number][0];
export type Omgevingscheck = Partial<Record<Omgevingsfactor, {
  gecontroleerd: boolean;
  notitie: string;
}>>;

export function leesOmgevingscheck(waarde: unknown): Omgevingscheck {
  const check: Omgevingscheck = {};
  if (!waarde || typeof waarde !== "object") return check;

  for (const [sleutel] of OMGEVINGSFACTOREN) {
    const punt = (waarde as Record<string, unknown>)[sleutel];
    if (!punt || typeof punt !== "object") continue;
    const { gecontroleerd, notitie } = punt as Record<string, unknown>;
    const tekst = typeof notitie === "string" ? notitie : "";
    if (gecontroleerd === true || tekst) {
      check[sleutel] = { gecontroleerd: gecontroleerd === true, notitie: tekst };
    }
  }
  return check;
}
