type Rechthoek = { left: number; right: number; top: number; bottom: number };

export type FotoInvoegplek = {
  positie: number;
  richting: "horizontaal" | "verticaal";
  x: number;
  y: number;
  lengte: number;
};

const randruimte = 16;
const lijnMarge = 8;
const midden = (a: number, b: number) => (a + b) / 2;

export function bepaalFotoInvoegplek(
  raster: Rechthoek,
  fotos: Rechthoek[],
  x: number,
  y: number,
): FotoInvoegplek | null {
  if (!fotos.length ||
    x < raster.left - randruimte || x > raster.right + randruimte ||
    y < raster.top - randruimte || y > raster.bottom + randruimte) return null;

  const horizontaal = (positie: number, hoogte: number): FotoInvoegplek => ({
    positie, richting: "horizontaal",
    x: lijnMarge, y: hoogte - raster.top,
    lengte: Math.max(0, raster.right - raster.left - 2 * lijnMarge),
  });
  if (y < fotos[0].top) return horizontaal(0, fotos[0].top - lijnMarge);

  // Foto’s staan in leesvolgorde: eerst links naar rechts, dan de volgende rij.
  const meerdereKolommen = fotos.some((foto, index) => index > 0 && foto.top === fotos[index - 1].top);
  for (let begin = 0; begin < fotos.length;) {
    let einde = begin + 1;
    while (einde < fotos.length && fotos[einde].top === fotos[begin].top) einde++;
    const eerste = fotos[begin];
    const laatste = fotos[einde - 1];
    const vorige = fotos[begin - 1];
    const volgende = fotos[einde];
    const boven = vorige ? midden(vorige.bottom, eerste.top) : eerste.top - lijnMarge;
    const onder = volgende ? midden(laatste.bottom, volgende.top) : laatste.bottom + lijnMarge;

    if (y < eerste.top) return horizontaal(begin, boven);
    if (y <= laatste.bottom) {
      if (!meerdereKolommen) return y < midden(eerste.top, eerste.bottom)
        ? horizontaal(begin, boven)
        : horizontaal(einde, onder);

      let positie = begin;
      while (positie < einde && x >= midden(fotos[positie].left, fotos[positie].right)) positie++;
      const links = positie === begin ? eerste.left - lijnMarge
        : positie === einde ? laatste.right + lijnMarge
          : midden(fotos[positie - 1].right, fotos[positie].left);
      return {
        positie, richting: "verticaal",
        x: links - raster.left, y: eerste.top - raster.top + lijnMarge,
        lengte: Math.max(0, laatste.bottom - eerste.top - 2 * lijnMarge),
      };
    }
    if (!volgende) return horizontaal(einde, onder);
    begin = einde;
  }
  return null;
}

export function doelFotoVoorInvoegplek(ids: string[], bronId: string, positie: number): string | undefined {
  const bron = ids.indexOf(bronId);
  if (bron < 0 || !Number.isInteger(positie) || positie < 0 || positie > ids.length) return undefined;
  const doel = positie > bron ? positie - 1 : positie;
  return doel === bron ? undefined : ids[doel];
}
