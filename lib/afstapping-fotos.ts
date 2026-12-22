import type { FotoRotatie } from "./foto-rotatie";

export const MAX_DOSSIERFOTOS = 50;
export const MAX_FOTO_BYTES = 3_800_000;
export const MAX_FOTO_OMSCHRIJVING = 1_000;
export const FOTODOSSIER_FOTOGRAAF = "sociaal inspecteur Bart Degroote";
export const MAX_ONGEVALSOMSCHRIJVING = 15_000;
export const MAX_ARBEIDSMIDDEL_VELD = 250;

export const ARBEIDSMIDDEL_FOTOS = {
  ARBEIDSMIDDEL: "Algemene foto",
  IDENTIFICATIEPLAATJE: "Foto identificatieplaatje",
} as const;

export type ArbeidsmiddelFotoCategorie = keyof typeof ARBEIDSMIDDEL_FOTOS;
export type AfstappingFotoCategorie = "DOSSIER" | ArbeidsmiddelFotoCategorie;
export const FOTO_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
export const MAX_FOTO_PIJLEN = 50;
export type FotoLetter = (typeof FOTO_LETTERS)[number];
export type FotoMarkering = { letter: FotoLetter; x: number; y: number };
export type FotoPunt = { x: number; y: number };
export type FotoPijl = { begin: FotoPunt; einde: FotoPunt };
export type AfstappingFoto = {
  id: string;
  categorie: AfstappingFotoCategorie;
  omschrijving: string;
  markeringen: FotoMarkering[];
  pijlen: FotoPijl[];
  rotatie?: FotoRotatie;
};

export type AfstappingFotoWijziging = { id: string; omschrijving?: string; markeringen: FotoMarkering[]; pijlen?: FotoPijl[]; rotatie?: FotoRotatie };
export type FotoConcept = AfstappingFoto & { url: string; bestand?: File };

export function bijschriftVeldId(fotoId: string): string {
  return `foto-bijschrift-${fotoId}`;
}

export function ontbrekendFotobijschrift(fotos: readonly Pick<AfstappingFoto, "id" | "omschrijving">[]) {
  const index = fotos.findIndex(({ omschrijving }) => !omschrijving.trim());
  return index < 0 ? null : { veldId: bijschriftVeldId(fotos[index].id), melding: `Vul de omschrijving bij foto ${index + 1} in.` };
}

export function verplaatsDossierfoto<T extends Pick<AfstappingFoto, "id" | "categorie">>(
  fotos: T[],
  fotoId: string,
  doelId: string,
): T[] {
  const dossierfotos = fotos.filter((foto) => foto.categorie === "DOSSIER");
  const van = dossierfotos.findIndex((foto) => foto.id === fotoId);
  const naar = dossierfotos.findIndex((foto) => foto.id === doelId);
  if (van < 0 || naar < 0 || van === naar) return fotos;

  const [foto] = dossierfotos.splice(van, 1);
  dossierfotos.splice(naar, 0, foto);
  let index = 0;
  return fotos.map((item) => item.categorie === "DOSSIER" ? dossierfotos[index++] : item);
}

export function isFotoLetter(waarde: unknown): waarde is FotoLetter {
  return FOTO_LETTERS.some((letter) => letter === waarde);
}

function leesFotoPunt(waarde: unknown): FotoPunt | null {
  if (!waarde || typeof waarde !== "object") return null;
  const { x, y } = waarde as Record<string, unknown>;
  if (typeof x !== "number" || !Number.isFinite(x) || x < 0 || x > 1 ||
    typeof y !== "number" || !Number.isFinite(y) || y < 0 || y > 1) return null;
  return { x, y };
}

export function leesFotoPijl(waarde: unknown): FotoPijl | null {
  if (!waarde || typeof waarde !== "object") return null;
  const { begin, einde } = waarde as Record<string, unknown>;
  const start = leesFotoPunt(begin);
  const punt = leesFotoPunt(einde);
  if (!start || !punt || Math.hypot(start.x - punt.x, start.y - punt.y) < 0.02) return null;
  return { begin: start, einde: punt };
}

export function leesFotoPijlen(waarde: unknown): FotoPijl[] | null {
  if (!Array.isArray(waarde) || waarde.length > MAX_FOTO_PIJLEN) return null;
  const resultaat: FotoPijl[] = [];
  for (const item of waarde) {
    const pijl = leesFotoPijl(item);
    if (!pijl) return null;
    resultaat.push(pijl);
  }
  return resultaat;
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

export function isAfstappingFotobestand({ name, type, size }: Pick<File, "name" | "type" | "size">): boolean {
  if (size === 0 || type === "image/svg+xml") return false;
  if (type.startsWith("image/")) return true;
  return (!type || type === "application/octet-stream") && /\.(avif|bmp|gif|heic|heif|jpe?g|png|tiff?|webp)$/i.test(name);
}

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
