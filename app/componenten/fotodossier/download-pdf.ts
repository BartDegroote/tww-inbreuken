import {
  AFSTAPPING_PDF_HOOFDING_PAD, maakAfstappingPdfBestandsnaam, maakAfstappingPdfBuffer,
  maakFotodossierPdfBestandsnaam, maakFotodossierPdfBuffer, type AfstappingPdfGegevens, type ExportFoto, type FotoPdfBasis,
} from "@/lib/afstapping-pdf-export";
import { ARBEIDSMIDDEL_FOTOS, type FotoConcept } from "@/lib/afstapping-fotos";
import { laadPdfFoto } from "@/lib/pdf-fotobestand";
import { controleerRokenPdfSjabloonIntegriteit, ROKEN_PDF_SJABLOON_PAD } from "@/lib/roken-pdf-export";

async function laadAsset(pad: string) {
  const antwoord = await fetch(pad);
  if (!antwoord.ok) throw new Error("De briefhoofding of het lettertype kon niet worden geladen.");
  return antwoord.arrayBuffer();
}

async function laadLetterbron() {
  const letterbron = await laadAsset(ROKEN_PDF_SJABLOON_PAD);
  await controleerRokenPdfSjabloonIntegriteit(letterbron);
  return letterbron;
}

function exportfotos(fotos: FotoConcept[]): ExportFoto[] {
  let volgnummer = 0;
  return fotos.map((foto) => {
    const titel = foto.categorie === "DOSSIER" ? `Foto ${++volgnummer}` : ARBEIDSMIDDEL_FOTOS[foto.categorie];
    return {
      categorie: foto.categorie, omschrijving: foto.omschrijving, markeringen: foto.markeringen, pijlen: foto.pijlen, rotatie: foto.rotatie,
      laadBeeld: async () => {
        try { return await laadPdfFoto(foto); }
        catch { throw new Error(`${titel} kon niet worden ingelezen. Controleer het bestand en probeer opnieuw.`); }
      },
    };
  });
}

function downloadPdf(bytes: Uint8Array<ArrayBuffer>, bestandsnaam: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = bestandsnaam;
  document.body.append(link);
  link.click();
  link.remove();
  // Geef mobiele browsers de tijd het bestand over te nemen.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function downloadAfstappingPdf(
  gegevens: Omit<AfstappingPdfGegevens, "fotos">,
  fotos: FotoConcept[],
  onFoto?: (nummer: number, totaal: number) => void,
): Promise<void> {
  const [hoofding, letterbron] = await Promise.all([laadAsset(AFSTAPPING_PDF_HOOFDING_PAD), laadLetterbron()]);
  const bytes = await maakAfstappingPdfBuffer(hoofding, letterbron, { ...gegevens, fotos: exportfotos(fotos) }, onFoto);
  downloadPdf(bytes, maakAfstappingPdfBestandsnaam(gegevens.basis.flow, gegevens.basis.onderneming));
}

export async function downloadFotodossierPdf(basis: FotoPdfBasis, fotos: FotoConcept[], onFoto?: (nummer: number, totaal: number) => void): Promise<void> {
  const bytes = await maakFotodossierPdfBuffer(await laadLetterbron(), basis, exportfotos(fotos), onFoto);
  downloadPdf(bytes, maakFotodossierPdfBestandsnaam(basis.flow, basis.adres));
}
