import { degrees, LineCapStyle, PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";

import type { AfstappingAanvulling, AfstappingOpmerking, Slachtoffergegevens } from "@/app/afstapping/actions";
import { labelArbeidsauditoraat, valideerArbeidsauditoraat } from "@/lib/afstapping-arbeidsauditoraat";
import { ARBEIDSMIDDEL_FOTOS, FOTODOSSIER_FOTOGRAAF, type AfstappingFotoCategorie, type FotoMarkering, type FotoPijl } from "@/lib/afstapping-fotos";
import { OMGEVINGSFACTOREN } from "@/lib/afstapping-omgeving";
import { ANDERE_HOEDANIGHEDEN } from "@/lib/afstapping-ondernemingen";
import { formatteerNaamVoorAfstappingExport, type AfstappingPersoon } from "@/lib/afstapping-personen";
import { formatteerKboNummer } from "@/lib/kbo-nummer";
import { haalIngebedLettertypeOp } from "@/lib/roken-pdf-export";
import { fotoPdfPlaats, gedraaideFotoMaat, type FotoRotatie } from "./foto-rotatie";

export const AFSTAPPING_PRODUCTNUMMER = "516";
export const AFSTAPPING_PDF_HOOFDING_PAD = "/sjablonen/516-afstapping-hoofding.png";
const W = 595.28;
const H = 841.89;
const BRIEFHOOFD_BOVEN = 36;
// Rechterrand van de afzendergegevens in het briefhoofd.
const BRIEFHOOFD_RECHTS = 39.25;
const TEKST_MARGE = 56.7; // 20 mm aan elke zijkant op A4.
const W_TEKST = W - TEKST_MARGE * 2;
const ONDER = 66;
const FOTO_MARGE = 32;
const BIJSCHRIFT_GROOTTE = 10.5;
const BIJSCHRIFT_REGEL = 14;
const INKT = rgb(0.1, 0.15, 0.22);
const SUB = rgb(0.32, 0.37, 0.44);
const BLAUW = rgb(0.06, 0.30, 0.53);
const LIJN = rgb(0.78, 0.83, 0.88);

export type ExportFoto = {
  categorie: AfstappingFotoCategorie;
  omschrijving: string;
  markeringen: FotoMarkering[];
  pijlen: FotoPijl[];
  rotatie?: FotoRotatie;
  laadBeeld: () => Promise<{ data: Uint8Array; type: "jpg" | "png" }>;
};
type FotoBlad = {
  foto: ExportFoto;
  titel: string;
  beeld: PDFImage;
  maat: { breedte: number; hoogte: number };
  liggend: boolean;
  bijschrift: PdfTekstregel[];
};
type PdfTekstregel = { tekst: string; laatsteInAlinea: boolean; grijsVanaf?: number };

export type AfstappingPdfGegevens = {
  basis: { onderneming: string; adres: string; datum: string; flow: string };
  slachtoffer: Pick<Slachtoffergegevens, "voornaam" | "naam" | "ongevalsdatum">;
  aanvulling: AfstappingAanvulling;
  personen: AfstappingPersoon[];
  opmerkingen: AfstappingOpmerking[];
  fotos: ExportFoto[];
};

function veiligNaamdeel(tekst: string, alternatief: string): string {
  return tekst.normalize("NFC").replace(/[<>:"/\\|?*\p{Cc}]/gu, " ").replace(/\s+/gu, " ").trim() || alternatief;
}

export function maakAfstappingPdfBestandsnaam(flow: string, onderneming: string): string {
  return `${veiligNaamdeel(flow, "Afstapping")} ${AFSTAPPING_PRODUCTNUMMER} ${veiligNaamdeel(onderneming.toLocaleUpperCase("nl-BE"), "ONDERNEMING").slice(0, 130)}.pdf`;
}

function datum(waarde: string): string {
  return waarde.trim().replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
}

function wrapMetAlineas(tekst: string, font: PDFFont, grootte: number, breedte = W_TEKST): PdfTekstregel[] {
  const resultaat: PdfTekstregel[] = [];
  const meet = (waarde: string) => font.widthOfTextAtSize(waarde, grootte);

  for (const lijn of tekst.normalize("NFC").replace(/\r\n?/g, "\n").split("\n")) {
    let regel = "";
    for (const woord of lijn.replace(/\p{Cc}/gu, " ").trim().split(/\s+/u).filter(Boolean)) {
      const voegToe = regel ? `${regel} ${woord}` : woord;
      if (meet(voegToe) <= breedte) {
        regel = voegToe;
        continue;
      }
      if (regel) resultaat.push({ tekst: regel, laatsteInAlinea: false });
      regel = "";
      if (meet(woord) <= breedte) {
        regel = woord;
        continue;
      }
      for (const teken of woord) {
        if (regel && meet(regel + teken) > breedte) {
          resultaat.push({ tekst: regel, laatsteInAlinea: false });
          regel = "";
        }
        regel += teken;
      }
    }
    resultaat.push({ tekst: regel, laatsteInAlinea: true });
  }
  return resultaat;
}

function wrap(tekst: string, font: PDFFont, grootte: number, breedte = W_TEKST): string[] {
  return wrapMetAlineas(tekst, font, grootte, breedte).map((regel) => regel.tekst);
}

function tekenTekstregel(
  blad: PDFPage,
  regel: PdfTekstregel,
  stijl: { x: number; y: number; breedte: number; size: number; font: PDFFont; color: typeof INKT; uitvullen: boolean },
) {
  if (!regel.tekst) return;
  const { x, y, breedte, size, font, color, uitvullen } = stijl;
  if (regel.grijsVanaf !== undefined) {
    const begin = regel.tekst.slice(0, regel.grijsVanaf);
    if (begin) blad.drawText(begin, { x, y, size, font, color });
    blad.drawText(regel.tekst.slice(regel.grijsVanaf), {
      x: x + font.widthOfTextAtSize(begin, size), y, size, font, color: SUB,
    });
    return;
  }
  const woorden = uitvullen && !regel.laatsteInAlinea ? regel.tekst.split(" ") : [];
  if (woorden.length < 2) {
    blad.drawText(regel.tekst, { x, y, size, font, color });
    return;
  }
  // De ingesloten Verdana gebruikt meerbyte-tekens. Plaats woorden
  // expliciet; PDF-woordafstand werkt daar niet betrouwbaar voor.
  const breedtes = woorden.map((woord) => font.widthOfTextAtSize(woord, size));
  const spatie = (breedte - breedtes.reduce((som, maat) => som + maat, 0)) / (woorden.length - 1);
  if (spatie <= 0 || spatie > 3 * font.widthOfTextAtSize(" ", size)) {
    blad.drawText(regel.tekst, { x, y, size, font, color });
    return;
  }
  let positie = x;
  for (const [index, woord] of woorden.entries()) {
    blad.drawText(index === woorden.length - 1 ? woord : woord + " ", { x: positie, y, size, font, color });
    positie += breedtes[index] + spatie;
  }
}

function bijschriftRegels(invoer: string, lettertype: PDFFont, liggend: boolean): PdfTekstregel[] {
  const tekst = invoer.trim();
  if (!tekst) return [];
  const breedte = (liggend ? H : W) - FOTO_MARGE * 2;
  const regels = wrapMetAlineas(tekst, lettertype, BIJSCHRIFT_GROOTTE, breedte);
  // Veel handmatige regeleinden mogen de foto niet onnodig verkleinen.
  // Bij een uitzonderlijk lang bijschrift herschikken we witruimte, niet de woorden.
  if (regels.length <= (liggend ? 7 : 10)) return regels;
  return wrapMetAlineas(tekst.replace(/\s+/gu, " "), lettertype, BIJSCHRIFT_GROOTTE, breedte);
}

function tekenAanduidingen(
  pagina: PDFPage,
  foto: ExportFoto,
  kader: { x: number; y: number; breedte: number; hoogte: number },
  lettertype: PDFFont,
) {
  const { x, y, breedte, hoogte } = kader;
  const korteZijde = Math.min(breedte, hoogte);
  const rood = rgb(239 / 255, 35 / 255, 60 / 255);
  const wit = rgb(1, 1, 1);
  const punt = (waarde: { x: number; y: number }) => ({ x: x + waarde.x * breedte, y: y + (1 - waarde.y) * hoogte });
  for (const pijl of foto.pijlen) {
    const begin = punt(pijl.begin);
    const einde = punt(pijl.einde);
    const hoek = Math.atan2(einde.y - begin.y, einde.x - begin.x);
    const bocht = Math.PI / 6.5;
    const lengte = Math.min(korteZijde * 0.065, Math.hypot(einde.x - begin.x, einde.y - begin.y) * 0.8);
    const punten = [hoek - bocht, hoek + bocht].map((richting) => ({
      x: einde.x - lengte * Math.cos(richting), y: einde.y - lengte * Math.sin(richting),
    }));
    const dikte = Math.max(1.3, korteZijde * 0.012);
    for (const [kleur, breed] of [[wit, dikte * 1.96], [rood, dikte]] as const) {
      for (const start of [begin, ...punten]) {
        pagina.drawLine({ start, end: einde, thickness: breed, color: kleur, lineCap: LineCapStyle.Round });
      }
    }
  }
  const maat = korteZijde * 0.075;
  const helft = maat / 2;
  for (const markering of foto.markeringen) {
    const positie = punt(markering);
    const cx = Math.max(x + helft, Math.min(x + breedte - helft, positie.x));
    const cy = Math.max(y + helft, Math.min(y + hoogte - helft, positie.y));
    pagina.drawRectangle({
      x: cx - helft, y: cy - helft, width: maat, height: maat,
      color: rgb(1, 0.875, 0.388), borderColor: INKT, borderWidth: maat * 0.09,
    });
    const grootte = maat * 0.64;
    pagina.drawText(markering.letter, {
      x: cx - lettertype.widthOfTextAtSize(markering.letter, grootte) / 2,
      y: cy - grootte * 0.32, size: grootte, font: lettertype, color: INKT,
    });
  }
}

export type FotoPdfBasis = { adres: string; datum: string; flow: string };
type PdfLettertypes = { normaal: PDFFont; vet: PDFFont };

export function maakFotodossierPdfBestandsnaam(flow: string, adres: string): string {
  return `${[veiligNaamdeel(flow, ""), "Fotodossier", veiligNaamdeel(adres, "").slice(0, 130)].filter(Boolean).join(" ")}.pdf`;
}

async function maakPdfMetLettertypes(letterbron: ArrayBuffer | Uint8Array, titel: string) {
  const [bron, pdf, { default: fontkit }] = await Promise.all([
    PDFDocument.load(letterbron), PDFDocument.create(), import("@pdf-lib/fontkit"),
  ]);
  pdf.registerFontkit(fontkit);
  pdf.setTitle(titel);
  pdf.setLanguage("nl-BE");
  const blad = bron.getPage(0);
  const [normaal, vet] = await Promise.all([
    pdf.embedFont(haalIngebedLettertypeOp(bron, blad, "Verdana"), { subset: true }),
    pdf.embedFont(haalIngebedLettertypeOp(bron, blad, "Verdana-Bold"), { subset: true }),
  ]);
  return { pdf, normaal, vet };
}

async function voegFotopaginasToe(
  pdf: PDFDocument, { normaal, vet }: PdfLettertypes, basis: FotoPdfBasis,
  fotos: ExportFoto[], onFoto?: (nummer: number, totaal: number) => void,
): Promise<Set<PDFPage>> {
  const fotoDatum = datum(basis.datum);
  const fotopaginas = new Set<PDFPage>();
  const fotobladen: FotoBlad[] = [];
  const maximaleRegels = { staand: 0, liggend: 0 };
  // Laad en embed elke foto één keer. We bepalen de gemeenschappelijke
  // bijschriftruimte vóór we de bladen tekenen, zodat elk kader gelijk blijft.
  for (const [index, foto] of fotos.entries()) {
    onFoto?.(index + 1, fotos.length);
    const { data, type } = await foto.laadBeeld();
    const beeld = type === "png" ? await pdf.embedPng(data) : await pdf.embedJpg(data);
    const maat = gedraaideFotoMaat(beeld.width, beeld.height, foto.rotatie ?? 0);
    const liggend = maat.breedte > maat.hoogte;
    const bijschrift = bijschriftRegels(foto.categorie === "DOSSIER" ? foto.omschrijving : "", normaal, liggend);
    const richting = liggend ? "liggend" : "staand";
    maximaleRegels[richting] = Math.max(maximaleRegels[richting], bijschrift.length);
    fotobladen.push({
      foto, beeld, maat, liggend, bijschrift,
      titel: foto.categorie === "DOSSIER" ? `Foto ${index + 1}` : ARBEIDSMIDDEL_FOTOS[foto.categorie],
    });
  }

  function fotobladIndeling(liggend: boolean, metFotodossierkop: boolean) {
    const [bladW, bladH] = liggend ? [H, W] : [W, H];
    const inhoudW = bladW - FOTO_MARGE * 2;
    const regelsLocatie = metFotodossierkop && basis.adres.trim()
      ? wrap(`Locatie: ${basis.adres.trim().replace(/\s+/gu, " ")}`, normaal, 9.5, inhoudW) : [];
    const kopY = bladH - 34;
    const titelY = metFotodossierkop ? kopY - 33 - regelsLocatie.length * 12.5 : kopY;
    const fotoBoven = titelY - 14;
    const fotoOnder = 61 + maximaleRegels[liggend ? "liggend" : "staand"] * BIJSCHRIFT_REGEL;
    return { bladW, bladH, inhoudW, regelsLocatie, kopY, titelY, fotoOnder, fotoRuimte: fotoBoven - fotoOnder };
  }

  const indelingen = fotobladen.map(({ liggend }, index) => fotobladIndeling(liggend, index === 0));
  const fotoLangeZijde = { staand: Number.POSITIVE_INFINITY, liggend: Number.POSITIVE_INFINITY };
  for (const [index, { maat, liggend, titel }] of fotobladen.entries()) {
    const richting = liggend ? "liggend" : "staand";
    const { inhoudW, fotoRuimte } = indelingen[index];
    if (fotoRuimte <= 0) throw new Error(`${titel}: de foto-omschrijving is te lang voor één A4-blad.`);
    const maximaal = liggend
      ? Math.min(inhoudW, fotoRuimte * maat.breedte / maat.hoogte)
      : Math.min(fotoRuimte, inhoudW * maat.hoogte / maat.breedte);
    fotoLangeZijde[richting] = Math.min(fotoLangeZijde[richting], maximaal);
  }

  for (const [index, { foto, beeld, maat, liggend, titel, bijschrift }] of fotobladen.entries()) {
    const richting = liggend ? "liggend" : "staand";
    const { bladW, bladH, inhoudW, regelsLocatie, kopY, titelY, fotoOnder, fotoRuimte } = indelingen[index];
    const blad = pdf.addPage([bladW, bladH]);
    fotopaginas.add(blad);
    if (index === 0) {
      blad.drawText("FOTODOSSIER", { x: FOTO_MARGE, y: kopY, size: 10, font: vet, color: BLAUW });
      blad.drawText(`Foto’s genomen door ${FOTODOSSIER_FOTOGRAAF} op ${fotoDatum}`, { x: FOTO_MARGE, y: kopY - 17, size: 9.5, font: normaal, color: SUB });
      regelsLocatie.forEach((regel, volgnummer) => {
        blad.drawText(regel, { x: FOTO_MARGE, y: kopY - 30 - volgnummer * 12.5, size: 9.5, font: normaal, color: SUB });
      });
    }
    blad.drawText(titel, { x: FOTO_MARGE, y: titelY, size: 11, font: vet, color: INKT });
    // Maak de breedte van liggende en de hoogte van staande foto's
    // onderling gelijk, zonder zichtbare beeldinformatie bij te snijden.
    const schaal = fotoLangeZijde[richting] / (liggend ? maat.breedte : maat.hoogte);
    const breedte = maat.breedte * schaal;
    const hoogte = maat.hoogte * schaal;
    const x = FOTO_MARGE + (inhoudW - breedte) / 2;
    const y = fotoOnder + (fotoRuimte - hoogte) / 2;
    const { hoek, ...plaats } = fotoPdfPlaats(x, y, breedte, hoogte, foto.rotatie ?? 0);
    blad.drawImage(beeld, { ...plaats, rotate: degrees(hoek) });
    tekenAanduidingen(blad, foto, { x, y, breedte, hoogte }, vet);
    for (const [index, regel] of bijschrift.entries()) {
      tekenTekstregel(blad, regel, {
        x: FOTO_MARGE,
        y: y - 15 - index * BIJSCHRIFT_REGEL,
        breedte: inhoudW, size: BIJSCHRIFT_GROOTTE, font: normaal, color: SUB, uitvullen: true,
      });
    }
  }
  return fotopaginas;
}

function voegPdfVoettekstenToe(pdf: PDFDocument, normaal: PDFFont, margeVoorBlad: (blad: PDFPage) => number, labelVoorBlad: (index: number) => string) {
  const paginas = pdf.getPages();
  paginas.forEach((blad, index) => {
    const marge = margeVoorBlad(blad);
    const rechtsX = blad.getWidth() - marge;
    blad.drawLine({ start: { x: marge, y: 48 }, end: { x: rechtsX, y: 48 }, thickness: 0.55, color: LIJN });
    const rechts = `Pagina ${index + 1}/${paginas.length}`;
    const voetLinks = labelVoorBlad(index);
    if (voetLinks) blad.drawText(voetLinks, { x: marge, y: 33, font: normaal, size: 8, color: BLAUW });
    blad.drawText(rechts, { x: rechtsX - normaal.widthOfTextAtSize(rechts, 8), y: 33, font: normaal, size: 8, color: BLAUW });
  });
}

export async function maakFotodossierPdfBuffer(
  letterbron: ArrayBuffer | Uint8Array,
  basis: FotoPdfBasis,
  fotos: ExportFoto[],
  onFoto?: (nummer: number, totaal: number) => void,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!fotos.length) throw new Error("Voeg minstens één foto toe.");
  const { pdf, normaal, vet } = await maakPdfMetLettertypes(letterbron, ["Fotodossier", basis.flow.trim()].filter(Boolean).join(" - "));
  await voegFotopaginasToe(pdf, { normaal, vet }, basis, fotos, onFoto);
  voegPdfVoettekstenToe(pdf, normaal, () => FOTO_MARGE, () => basis.flow);
  return new Uint8Array(await pdf.save());
}

export async function maakAfstappingPdfBuffer(
  hoofding: ArrayBuffer | Uint8Array,
  letterbron: ArrayBuffer | Uint8Array,
  gegevens: AfstappingPdfGegevens,
  onFoto?: (nummer: number, totaal: number) => void,
): Promise<Uint8Array<ArrayBuffer>> {
  const auditoraat = valideerArbeidsauditoraat(gegevens.aanvulling.arbeidsauditoraat);
  if ("fout" in auditoraat) throw new Error(auditoraat.fout);
  const { pdf, normaal, vet } = await maakPdfMetLettertypes(letterbron, `Afstappingsverslag ${AFSTAPPING_PRODUCTNUMMER} - ${gegevens.basis.flow}`);
  const kop = await pdf.embedPng(hoofding);

  let pagina = pdf.addPage([W, H]);
  const kopHoogte = W * kop.height / kop.width;
  pagina.drawImage(kop, { x: 0, y: H - BRIEFHOOFD_BOVEN - kopHoogte, width: W, height: kopHoogte });
  pagina.drawText(AFSTAPPING_PRODUCTNUMMER, {
    x: W - BRIEFHOOFD_RECHTS - normaal.widthOfTextAtSize(AFSTAPPING_PRODUCTNUMMER, 9),
    y: H - BRIEFHOOFD_BOVEN + 6, size: 9, font: normaal, color: SUB,
  });
  let cursor = H - BRIEFHOOFD_BOVEN - kopHoogte - 27;
  const { basis, slachtoffer, aanvulling } = gegevens;
  const datumAfstapping = datum(basis.datum);

  function nieuwePagina() {
    pagina = pdf.addPage([W, H]);
    cursor = H - 55;
    pagina.drawText("AFSTAPPINGSVERSLAG", { x: TEKST_MARGE, y: cursor, size: 9, font: vet, color: BLAUW });
    pagina.drawLine({ start: { x: TEKST_MARGE, y: cursor - 10 }, end: { x: W - TEKST_MARGE, y: cursor - 10 }, thickness: 0.55, color: LIJN });
    cursor -= 31;
  }

  function ruimte(minimum: number) {
    if (cursor - minimum < ONDER) nieuwePagina();
  }

  function tekst(waarde: string, stijl: { font?: PDFFont; grootte?: number; stap?: number; kleur?: typeof INKT; marge?: number; uitvullen?: boolean; opsomming?: "punt" | number; grijsNaschrift?: string } = {}) {
    const { font = normaal, grootte = 10.5, stap = 15, kleur = INKT, marge = 5, uitvullen = false, opsomming, grijsNaschrift } = stijl;
    const inhoud = waarde.trim();
    if (!inhoud) return;
    const inspringing = opsomming === "punt" ? 15 : typeof opsomming === "number" ? 32 : 0;
    const breedte = W_TEKST - inspringing;
    const regels = wrapMetAlineas(inhoud, font, grootte, breedte);
    const laatste = regels.at(-1);
    if (grijsNaschrift && laatste) {
      // Sluit aan op de laatste regel van de persoon, met dezelfde inspringing bij terugloop.
      const aangevuldeRegels = wrapMetAlineas(`${laatste.tekst} ${grijsNaschrift}`, font, grootte, breedte);
      regels.splice(-1, 1, ...aangevuldeRegels.map((regel, index) => {
        const grijsVanaf = index === 0 ? laatste.tekst.length + 1 : 0;
        return grijsVanaf < regel.tekst.length ? { ...regel, grijsVanaf } : regel;
      }));
    }
    for (const [index, regel] of regels.entries()) {
      ruimte(stap);
      if (index === 0 && opsomming === "punt") {
        pagina.drawCircle({ x: TEKST_MARGE + 4, y: cursor - grootte * 0.68, size: 1.55, color: SUB });
      } else if (index === 0 && typeof opsomming === "number") {
        const nummer = `${opsomming}.`;
        pagina.drawText(nummer, {
          x: TEKST_MARGE + inspringing - 8 - font.widthOfTextAtSize(nummer, grootte),
          y: cursor - grootte, size: grootte, font, color: SUB,
        });
      }
      tekenTekstregel(pagina, regel, { x: TEKST_MARGE + inspringing, y: cursor - grootte, breedte, size: grootte, font, color: kleur, uitvullen });
      cursor -= stap;
    }
    cursor -= marge;
  }

  function onderdeel(titel: string, { labelRechts, sub = false, extraRuimte = 0 }: { labelRechts?: string; sub?: boolean; extraRuimte?: number } = {}) {
    ruimte((sub ? 45 : 61) + extraRuimte);
    cursor -= sub ? 4 : 6;
    if (labelRechts) {
      pagina.drawText(labelRechts, {
        x: W - TEKST_MARGE - vet.widthOfTextAtSize(labelRechts, 9), y: cursor - 11, size: 9, font: vet, color: SUB,
      });
    }
    tekst(titel, { font: vet, grootte: sub ? 10.5 : 12, stap: sub ? 15 : 18, kleur: BLAUW, marge: 2 });
    pagina.drawLine({ start: { x: TEKST_MARGE, y: cursor }, end: { x: W - TEKST_MARGE, y: cursor }, thickness: 0.55, color: LIJN });
    cursor -= 7;
  }

  function veld(label: string, waarde: string) {
    if (waarde.trim()) tekst(`${label}: ${waarde.trim()}`, { marge: 2 });
  }

  tekst("Afstappingsverslag", { font: vet, grootte: 24, stap: 32, marge: 5 });
  veld("Flow", basis.flow);
  veld("Onderneming", basis.onderneming);
  veld("Adres afstapping", basis.adres);
  veld("Datum afstapping", datumAfstapping);

  const ondernemingen = aanvulling.ondernemingen.filter(({ naam, kbo }) => naam.trim() || kbo.trim());
  const ondernemingsnamen = new Map(ondernemingen.map(({ id, naam }) => [id, naam.trim()]));
  if (ondernemingen.length) {
    onderdeel("Betrokken ondernemingen");
    for (const onderneming of ondernemingen) {
      ruimte(45);
      tekst(onderneming.naam, { font: vet, marge: 1 });
      veld("KBO", formatteerKboNummer(onderneming.kbo));
      const andere = ANDERE_HOEDANIGHEDEN.find(([code]) => code === onderneming.andereHoedanigheid)?.[1];
      veld("Hoedanigheid", [
        onderneming.werkgeverSlachtoffer ? "Werkgever slachtoffer" : "",
        onderneming.andereInspectiedienst ? "Andere inspectiedienst" : "",
        andere,
      ].filter(Boolean).join(" / "));
      veld("Contact", onderneming.contactgegevens);
      cursor -= 6;
    }
  }

  const slachtofferNaam = [slachtoffer.voornaam.trim(), slachtoffer.naam.trim().toLocaleUpperCase("nl-BE")].filter(Boolean).join(" ");
  if (slachtofferNaam || slachtoffer.ongevalsdatum.trim()) {
    onderdeel("Slachtoffer");
    veld("Naam", slachtofferNaam);
    veld("Datum ongeval", datum(slachtoffer.ongevalsdatum));
  }

  const personen = gegevens.personen.filter((persoon) => formatteerNaamVoorAfstappingExport(persoon).trim());
  if (personen.length) {
    onderdeel("Ontmoete personen");
    for (const persoon of personen) {
      const aanspreking = persoon.aanspreking === "HEER" ? "de heer " : persoon.aanspreking === "MEVROUW" ? "mevrouw " : "";
      const naam = aanspreking + formatteerNaamVoorAfstappingExport(persoon);
      const onderneming = ondernemingsnamen.get(persoon.ondernemingId);
      tekst([naam, persoon.functie.trim()].filter(Boolean).join(", "), {
        opsomming: "punt",
        grijsNaschrift: onderneming ? `[${onderneming}]` : undefined,
      });
    }
  }

  onderdeel("Verslag afstapping");
  tekst(aanvulling.ongevalsomschrijving, { uitvullen: true });

  const arbeidsmiddelfotos = gegevens.fotos.filter(({ categorie }) => categorie !== "DOSSIER");
  if (aanvulling.merkType.trim() || aanvulling.serienummer.trim() || arbeidsmiddelfotos.length) {
    onderdeel("Betrokken arbeidsmiddel", { sub: true });
    veld("Merk en type", aanvulling.merkType);
    veld("Serienummer", aanvulling.serienummer);
    if (arbeidsmiddelfotos.length) tekst("Zie de arbeidsmiddelfoto’s in het fotodossier.", { kleur: SUB });
  }

  const omgeving = OMGEVINGSFACTOREN.flatMap(([sleutel, label]) => {
    const punt = aanvulling.omgevingscheck[sleutel];
    return punt && (punt.gecontroleerd || punt.notitie.trim()) ? [{ label, punt }] : [];
  });
  if (omgeving.length) {
    onderdeel("Omgevingsfactoren", { sub: true });
    for (const { label, punt } of omgeving) {
      veld(label, [punt.gecontroleerd ? "Gecontroleerd" : "", punt.notitie.trim()].filter(Boolean).join(" - "));
    }
  }

  const opmerkingen = gegevens.opmerkingen.filter(({ tekst }) => tekst.trim());
  const ontvangenDocumenten = aanvulling.ontvangenDocumenten.flatMap(({ naam, ondernemingId }) => {
    const afzender = ondernemingsnamen.get(ondernemingId);
    return naam.trim() && afzender ? [{ naam: naam.trim(), afzender }] : [];
  });
  if (ontvangenDocumenten.length) {
    onderdeel("Ontvangen documenten ter plaatse", { sub: true, extraRuimte: 15 });
    for (const [index, { naam, afzender }] of ontvangenDocumenten.entries()) {
      tekst(`${naam} - ontvangen van ${afzender}`, { opsomming: index + 1 });
    }
  }

  if (opmerkingen.length) {
    onderdeel("Andere opmerkingen", { sub: true });
    opmerkingen.forEach((opmerking, index) => tekst(`${index + 1}. ${opmerking.tekst.trim()}`));
  }

  const { afdeling, naam: auditoraatNaam } = auditoraat.keuze;
  if (afdeling || auditoraatNaam) {
    onderdeel("Arbeidsauditoraat");
    veld("Afdeling", labelArbeidsauditoraat(afdeling));
    veld("Naam", auditoraatNaam);
  }

  onderdeel("Acties", { sub: true, labelRechts: aanvulling.werkgeverGeinformeerd ? undefined : "Nog uit te voeren" });
  const actie = aanvulling.werkgeverGeinformeerd ? "Werkgever werd geïnformeerd" : "Werkgever informeren";
  tekst(`${actie} over de verplichting om een omstandig verslag te bezorgen en over wie het moet opmaken.`);

  const afsluiting = "Hebt u vragen, is iets onduidelijk of wilt u feedback geven over deze afstapping of dit verslag? Neem dan gerust per e-mail of telefonisch contact met mij op.";
  ruimte(34 + wrap(afsluiting, normaal, 10.5).length * 15);
  cursor -= 14;
  tekst(afsluiting);
  tekst("sociaal inspecteur Bart Degroote");

  const dossierfotos = gegevens.fotos.filter(({ categorie }) => categorie === "DOSSIER");
  const fotopaginas = await voegFotopaginasToe(pdf, { normaal, vet }, basis, [...dossierfotos, ...arbeidsmiddelfotos], onFoto);
  voegPdfVoettekstenToe(pdf, normaal, (blad) => fotopaginas.has(blad) ? FOTO_MARGE : TEKST_MARGE,
    (index) => index === 0 ? basis.flow : `${basis.flow}  |  Product ${AFSTAPPING_PRODUCTNUMMER}`);
  return new Uint8Array(await pdf.save());
}
