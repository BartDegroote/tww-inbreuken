import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";

import { AFSTAPPING_PDF_HOOFDING_PAD } from "./afstapping-pdf-export";
import { maakSchrijvenBestandsnaam, normaliseerSchrijven, SCHRIJVEN_AFZENDER, schrijvenDatum, type SchrijvenGegevens } from "./opstellen-schrijven";
import { controleerRokenPdfSjabloonIntegriteit, haalIngebedLettertypeOp, ROKEN_PDF_SJABLOON_PAD } from "./roken-pdf-export";

const BREEDTE = 595.28;
const HOOGTE = 841.89;
const LINKS = 74.5;
const RECHTS = BREEDTE - 39.25;
const TEKSTBREEDTE = RECHTS - LINKS;
const GROOTTE = 10.5;
const REGEL = 14.5;
const ONDER = 66;
const HANDTEKENING_RUIMTE = 71;
const BLAUW = rgb(0, 0.39, 0.72);

function regels(tekst: string, font: PDFFont, grootte: number): string[] {
  const resultaat: string[] = [];
  const past = (regel: string) => font.widthOfTextAtSize(regel, grootte) <= TEKSTBREEDTE;
  for (const invoerregel of tekst.split("\n")) {
    let regel = "";
    for (const woord of invoerregel.split(/\s+/u).filter(Boolean)) {
      const aangevuld = regel ? `${regel} ${woord}` : woord;
      if (past(aangevuld)) { regel = aangevuld; continue; }
      if (regel) resultaat.push(regel);
      regel = "";
      if (past(woord)) { regel = woord; continue; }
      for (const teken of woord) {
        if (regel && !past(regel + teken)) { resultaat.push(regel); regel = ""; }
        regel += teken;
      }
    }
    resultaat.push(regel);
  }
  return resultaat;
}

export async function maakSchrijvenPdfBuffer(
  hoofding: ArrayBuffer | Uint8Array, letterbron: ArrayBuffer | Uint8Array, invoer: SchrijvenGegevens,
  opgemaaktOp = new Date(),
): Promise<Uint8Array> {
  const gegevens = normaliseerSchrijven(invoer);
  if (!gegevens.onderneming || !gegevens.adres || !gegevens.onderwerp || !gegevens.inhoud) {
    throw new Error("Vul de onderneming, het adres, het onderwerp en de inhoud van je brief in.");
  }
  const [bron, pdf, { default: fontkit }] = await Promise.all([
    PDFDocument.load(letterbron), PDFDocument.create(), import("@pdf-lib/fontkit"),
  ]);
  pdf.registerFontkit(fontkit);
  pdf.setTitle(gegevens.onderwerp);
  pdf.setLanguage("nl-BE");
  pdf.setAuthor(SCHRIJVEN_AFZENDER.naam);
  const bronPagina = bron.getPage(0);
  const [normaal, vet, briefhoofd] = await Promise.all([
    pdf.embedFont(haalIngebedLettertypeOp(bron, bronPagina, "Verdana"), { subset: true }),
    pdf.embedFont(haalIngebedLettertypeOp(bron, bronPagina, "Verdana-Bold"), { subset: true }),
    pdf.embedPng(hoofding),
  ]);
  for (const [veld, tekst, font] of [
    ["de onderneming", gegevens.onderneming, normaal], ["de contactpersoon", gegevens.persoon, normaal],
    ["het adres", gegevens.adres, normaal], ["het onderwerp", gegevens.onderwerp, vet],
    ["de inhoud", gegevens.inhoud, normaal],
  ] as const) {
    const ondersteund = new Set(font.getCharacterSet());
    if ([...tekst].some((teken) => !/\s/u.test(teken) && !ondersteund.has(teken.codePointAt(0)!))) {
      throw new Error(`In ${veld} staat een teken dat het lettertype niet ondersteunt. Vervang dat teken en probeer opnieuw.`);
    }
  }

  const nieuwBlad = () => pdf.addPage([BREEDTE, HOOGTE]);
  let pagina = nieuwBlad();
  const kopHoogte = briefhoofd.height * BREEDTE / briefhoofd.width;
  pagina.drawImage(briefhoofd, { x: 0, y: HOOGTE - 36 - kopHoogte, width: BREEDTE, height: kopHoogte });

  const adresregels = regels([gegevens.onderneming, gegevens.persoon, gegevens.adres].filter(Boolean).join("\n"), normaal, GROOTTE);
  const onderwerpregels = regels(`Betreft: ${gegevens.onderwerp}`, vet, 11);
  if (adresregels.length > 10) throw new Error("Verkort het adresblok tot maximaal tien regels.");
  let cursor = HOOGTE - 161;
  function tekenRegel(blad: PDFPage, tekst: string, y: number, font = normaal, size = GROOTTE) {
    if (tekst) blad.drawText(tekst, { x: LINKS, y, font, size });
  }
  for (const regel of adresregels) {
    tekenRegel(pagina, regel, cursor);
    cursor -= REGEL;
  }
  // Zoals op de 105-brief: metadata boven Betreft, met de datum rechts.
  const kenmerkY = Math.min(HOOGTE - 252, cursor - 9);
  const metadata = (x: number, label: string, waarde: string) => {
    pagina.drawText(label, { x, y: kenmerkY, font: normaal, size: 8 });
    pagina.drawText(waarde, { x, y: kenmerkY - 12, font: normaal, size: 8 });
  };
  if (gegevens.flow) metadata(354, "Ons kenmerk:", gegevens.flow);
  metadata(489, "Gent,", schrijvenDatum(opgemaaktOp));
  cursor = kenmerkY - 37;
  for (const regel of onderwerpregels) {
    tekenRegel(pagina, regel, cursor, vet, 11);
    cursor -= REGEL;
  }
  cursor -= 12;

  const inhoud = regels(gegevens.inhoud, normaal, GROOTTE);
  let index = 0;
  while (index < inhoud.length) {
    const capaciteit = Math.floor((cursor - ONDER) / REGEL) + 1;
    const metOndertekening = Math.floor((cursor - ONDER - HANDTEKENING_RUIMTE) / REGEL) + 1;
    const over = inhoud.length - index;
    // Laat op de laatste pagina ook ruimte voor een handtekening; voorkom een losse ondertekenpagina.
    const aantal = over <= metOndertekening ? over : Math.min(capaciteit, Math.max(0, over - 3));
    for (let i = 0; i < aantal; i++, index++, cursor -= REGEL) {
      tekenRegel(pagina, inhoud[index], cursor);
    }
    if (index < inhoud.length) {
      pagina = nieuwBlad();
      cursor = HOOGTE - 60;
    }
  }
  tekenRegel(pagina, "Met hoogachting,", cursor - 9);
  tekenRegel(pagina, `${SCHRIJVEN_AFZENDER.naam},`, cursor - 43);
  tekenRegel(pagina, SCHRIJVEN_AFZENDER.titel, cursor - 57);

  const paginas = pdf.getPages();
  for (const [nummer, blad] of paginas.entries()) {
    blad.drawLine({ start: { x: 42, y: 45 }, end: { x: RECHTS, y: 45 }, color: BLAUW, thickness: 0.45 });
    const label = `Pagina ${nummer + 1}/${paginas.length}`;
    blad.drawText(label, { x: RECHTS - normaal.widthOfTextAtSize(label, 7), y: 35, size: 7, font: normaal, color: BLAUW });
  }
  return pdf.save();
}

export async function downloadSchrijvenPdf(gegevens: SchrijvenGegevens) {
  const laad = async (pad: string) => {
    const antwoord = await fetch(pad, { cache: "no-store" });
    if (!antwoord.ok) throw new Error("De briefhoofding of het lettertype kon niet worden geladen.");
    return antwoord.arrayBuffer();
  };
  const [hoofding, letterbron] = await Promise.all([laad(AFSTAPPING_PDF_HOOFDING_PAD), laad(ROKEN_PDF_SJABLOON_PAD)]);
  await controleerRokenPdfSjabloonIntegriteit(letterbron);
  const bytes = await maakSchrijvenPdfBuffer(hoofding, letterbron, gegevens);
  const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = maakSchrijvenBestandsnaam(gegevens);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
