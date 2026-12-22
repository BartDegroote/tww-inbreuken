export function verplaatsInspectieFoto<T extends { id: string }>(fotos: T[], id: string, doel: string): T[] {
  const van = fotos.findIndex((foto) => foto.id === id);
  const naar = fotos.findIndex((foto) => foto.id === doel);
  if (van < 0 || naar < 0 || van === naar) return fotos;
  const volgende = [...fotos];
  volgende.splice(naar, 0, ...volgende.splice(van, 1));
  return volgende;
}

export function bewaardeInspectieFotoPosities(fotos: readonly { id: string; url?: string }[]) {
  return fotos.flatMap((foto, volgorde) => foto.url ? [{ id: foto.id, volgorde }] : []);
}

export function geldigeFotoPositie(waarde: unknown, maximum: number): waarde is number {
  return typeof waarde === "number" && Number.isInteger(waarde) && waarde >= 0 && waarde < maximum;
}

export function leesInspectieFotoUpload(formulier: FormData, maximum: number) {
  const waarde = formulier.get("volgorde");
  const volgorde = typeof waarde === "string" && /^\d+$/.test(waarde) ? Number(waarde) : undefined;
  if (waarde !== null && !geldigeFotoPositie(volgorde, maximum)) return null;
  const fotoId = formulier.get("fotoId");
  if (fotoId !== null && (typeof fotoId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(fotoId))) return null;
  return { volgorde, fotoId };
}
