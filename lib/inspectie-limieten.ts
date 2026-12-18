export const MAX_FOTOS_PER_INBREUK = 4;
export const MAX_FOTOS_PER_OPMERKING = 2;

export function selecteerInbreukFotos<T>(aantalHuidig: number, selectie: ArrayLike<T>) {
  const vrijePlaatsen = Math.max(0, MAX_FOTOS_PER_INBREUK - aantalHuidig);
  const aantalToegevoegd = Math.min(vrijePlaatsen, selectie.length);
  return {
    toegevoegd: Array.from({ length: aantalToegevoegd }, (_, index) => selectie[index]),
    overgeslagen: selectie.length - aantalToegevoegd,
  };
}
