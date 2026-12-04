export const MAX_DOSSIERFOTOS = 50;
export const MAX_FOTO_BYTES = 3_800_000;
export const MAX_FOTO_OMSCHRIJVING = 1_000;
export const MAX_ONGEVALSOMSCHRIJVING = 15_000;
export const MAX_ARBEIDSMIDDEL_VELD = 250;

export const ARBEIDSMIDDEL_FOTOS = {
  ARBEIDSMIDDEL: "Algemene foto",
  IDENTIFICATIEPLAATJE: "Foto identificatieplaatje",
} as const;

export type ArbeidsmiddelFotoCategorie = keyof typeof ARBEIDSMIDDEL_FOTOS;
export type AfstappingFotoCategorie = "DOSSIER" | ArbeidsmiddelFotoCategorie;
export const FOTO_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
export type FotoLetter = (typeof FOTO_LETTERS)[number];
export type FotoMarkering = { letter: FotoLetter; x: number; y: number };
export type AfstappingFoto = {
  id: string;
  categorie: AfstappingFotoCategorie;
  omschrijving: string;
  markeringen: FotoMarkering[];
};

export type AfstappingFotoWijziging = { id: string; omschrijving?: string; markeringen: FotoMarkering[] };

export function isFotoLetter(waarde: unknown): waarde is FotoLetter {
  return FOTO_LETTERS.some((letter) => letter === waarde);
}

export function leesFotoMarkeringen(waarde: unknown): FotoMarkering[] | null {
  if (!Array.isArray(waarde) || waarde.length > FOTO_LETTERS.length) return null;
  const resultaat: FotoMarkering[] = [];
  const letters = new Set<FotoLetter>();
  for (const markering of waarde) {
    if (!markering || typeof markering !== "object") return null;
    const { letter, x, y } = markering as Record<string, unknown>;
    if (!isFotoLetter(letter) || letters.has(letter) ||
      typeof x !== "number" || !Number.isFinite(x) || x < 0 || x > 1 ||
      typeof y !== "number" || !Number.isFinite(y) || y < 0 || y > 1) return null;
    resultaat.push({ letter, x, y });
    letters.add(letter);
  }
  return resultaat.sort((a, b) => a.letter.localeCompare(b.letter));
}

export const FOTO_ID_PATROON = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const FOTO_MIMETYPES = ["image/jpeg", "image/png", "image/webp"];

export function herkenFotoType(data: Uint8Array): string | null {
  const begintMet = (bytes: number[], offset = 0) =>
    bytes.every((byte, index) => data[offset + index] === byte);

  if (begintMet([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (begintMet([137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
  if (begintMet([82, 73, 70, 70]) && begintMet([87, 69, 66, 80], 8)) return "image/webp";
  return null;
}

export function afstappingFotoUrl(afstappingId: string, fotoId: string): string {
  return `/api/afstapping/${encodeURIComponent(afstappingId)}/fotos/${encodeURIComponent(fotoId)}`;
}
