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
export type AfstappingFoto = {
  id: string;
  categorie: AfstappingFotoCategorie;
  omschrijving: string;
};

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
