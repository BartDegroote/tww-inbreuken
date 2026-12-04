function tiffVelden(tiff: DataView, begin: number, littleEndian: boolean): Map<number, number> | null {
  if (begin < 8 || begin + 2 > tiff.byteLength) return null;
  const aantal = tiff.getUint16(begin, littleEndian);
  if (begin + 2 + aantal * 12 + 4 > tiff.byteLength) return null;
  const velden = new Map<number, number>();
  for (let index = 0; index < aantal; index++) {
    const positie = begin + 2 + index * 12;
    const tag = tiff.getUint16(positie, littleEndian);
    if (velden.has(tag)) return null;
    velden.set(tag, positie);
  }
  return velden;
}

function kanExifWeg(exif: Uint8Array): boolean {
  if (exif.length < 14 || ![0x45, 0x78, 0x69, 0x66, 0, 0].every((byte, index) => exif[index] === byte)) return false;
  const tiff = new DataView(exif.buffer, exif.byteOffset + 6, exif.byteLength - 6);
  const byteVolgorde = tiff.getUint16(0);
  if (byteVolgorde !== 0x4949 && byteVolgorde !== 0x4d4d) return false;
  const littleEndian = byteVolgorde === 0x4949;
  if (tiff.getUint16(2, littleEndian) !== 42) return false;
  const hoofdvelden = tiffVelden(tiff, tiff.getUint32(4, littleEndian), littleEndian);
  if (!hoofdvelden) return false;

  function isEnkeleWaarde(positie: number, type: number) {
    return tiff.getUint16(positie + 2, littleEndian) === type && tiff.getUint32(positie + 4, littleEndian) === 1;
  }
  function isShortEen(positie: number) {
    return isEnkeleWaarde(positie, 3) && tiff.getUint16(positie + 8, littleEndian) === 1;
  }

  const orientatie = hoofdvelden.get(0x0112);
  if (orientatie !== undefined && !isShortEen(orientatie)) return false;
  const exifVeldenPositie = hoofdvelden.get(0x8769);
  if (exifVeldenPositie === undefined) return true;
  if (!isEnkeleWaarde(exifVeldenPositie, 4)) return false;
  const exifVelden = tiffVelden(tiff, tiff.getUint32(exifVeldenPositie + 8, littleEndian), littleEndian);
  if (!exifVelden) return false;
  const kleurruimte = exifVelden.get(0xa001);
  return kleurruimte === undefined || isShortEen(kleurruimte);
}

// In de ene baseline-scan zijn alleen gevulde 0xff-bytes en restartmarkers toegestaan.
// Zo eindigt de kopie echt bij EOI, zonder extra scans of verborgen bijlagen.
function heeftEenScan(jpeg: Uint8Array, begin: number): boolean {
  for (let positie = begin; positie < jpeg.length; positie++) {
    if (jpeg[positie] !== 0xff) continue;
    do { positie++; } while (jpeg[positie] === 0xff);
    const marker = jpeg[positie];
    if (marker === 0xd9) return positie === jpeg.length - 1;
    if (marker !== 0 && !(marker >= 0xd0 && marker <= 0xd7)) return false;
  }
  return false;
}

/** Hergebruik de oorspronkelijke beelddata van een kleinere, gewone YCbCr-JPEG.
 * Bij onbekende metadata, kleurprofielen of een andere oriëntatie wint de bestaande canvasroute.
 * Exif en JPEG-commentaren mogen nooit in een nieuwe PDF terechtkomen. */
export function verliesvrijeAfstappingPdfJpeg(
  bron: Uint8Array, breedte: number, hoogte: number, standaardJpegBytes: number,
): Uint8Array<ArrayBuffer> | null {
  if (bron[0] !== 0xff || bron[1] !== 0xd8) return null;
  const data = new DataView(bron.buffer, bron.byteOffset, bron.byteLength);
  const delen = [bron.subarray(0, 2)];
  let heeftJfif = false;
  let heeftExif = false;
  let heeftKader = false;
  let lengte = 2;

  for (let begin = 2; begin + 4 <= bron.length;) {
    if (bron[begin] !== 0xff) return null;
    const marker = bron[begin + 1];
    const payload = begin + 4;
    const segmentLengte = data.getUint16(begin + 2);
    const einde = begin + 2 + segmentLengte;
    if (segmentLengte < 2 || einde > bron.length) return null;

    if (marker === 0xe0) {
      // Houd alleen de vaste JFIF-kop, zonder ingesloten miniatuur.
      if (heeftJfif || segmentLengte !== 16 || bron[payload + 12] || bron[payload + 13] ||
        ![0x4a, 0x46, 0x49, 0x46, 0].every((byte, index) => bron[payload + index] === byte)) return null;
      heeftJfif = true;
    } else if (marker === 0xe1 || marker === 0xfe) {
      if (marker === 0xe1) {
        if (heeftExif || !kanExifWeg(bron.subarray(payload, einde))) return null;
        heeftExif = true;
      }
      begin = einde;
      continue;
    } else if (marker === 0xc0) {
      if (heeftKader || segmentLengte !== 17 || bron[payload] !== 8 || bron[payload + 5] !== 3 ||
        bron[payload + 6] !== 1 || bron[payload + 9] !== 2 || bron[payload + 12] !== 3 ||
        data.getUint16(payload + 1) !== hoogte || data.getUint16(payload + 3) !== breedte) return null;
      heeftKader = true;
    } else if (marker === 0xda) {
      // Componenten 1, 2 en 3 zonder Adobe- of kleurprofielmarkering
      // worden ook zonder JFIF-kop in de browser en in PDF als YCbCr gelezen.
      if (!heeftKader || segmentLengte !== 12 || bron[payload] !== 3 ||
        bron[payload + 1] !== 1 || bron[payload + 3] !== 2 || bron[payload + 5] !== 3) return null;
      lengte += bron.length - begin;
      if (lengte > standaardJpegBytes || !heeftEenScan(bron, einde)) return null;
      delen.push(bron.subarray(begin));
      const jpeg = new Uint8Array(lengte);
      let positie = 0;
      for (const deel of delen) {
        jpeg.set(deel, positie);
        positie += deel.length;
      }
      return jpeg;
    } else if (marker !== 0xdb && marker !== 0xc4 && marker !== 0xdd) {
      return null;
    }

    delen.push(bron.subarray(begin, einde));
    lengte += einde - begin;
    begin = einde;
  }
  return null;
}
