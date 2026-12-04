import {
  AFSTAPPING_PDF_HOOFDING_PAD, maakAfstappingPdfBestandsnaam, maakAfstappingPdfBuffer, type AfstappingPdfGegevens,
} from "@/lib/afstapping-pdf-export";
import { ARBEIDSMIDDEL_FOTOS, MAX_FOTO_BYTES } from "@/lib/afstapping-fotos";
import { verliesvrijeAfstappingPdfJpeg } from "@/lib/afstapping-pdf-jpeg";
import { controleerRokenPdfSjabloonIntegriteit, ROKEN_PDF_SJABLOON_PAD } from "@/lib/roken-pdf-export";

import type { FotoConcept } from "./AfstappingDetails";

// Ongeveer 300 ppi op A4 over de lange zijde, zonder kleine bronnen op te schalen.
const PDF_FOTO_MAX_ZIJDE = 3200;
const PDF_JPEG_KWALITEIT = 0.95;

async function laadBeeld(foto: FotoConcept) {
  let bestand: Blob | undefined = foto.bestand;
  if (!bestand) {
    const antwoord = await fetch(foto.url, { cache: "no-store" });
    if (!antwoord.ok) throw new Error("De foto kon niet worden opgehaald.");
    bestand = await antwoord.blob();
  }
  const bitmap = await createImageBitmap(bestand);
  try {
    const canvas = document.createElement("canvas");
    const schaal = Math.min(1, PDF_FOTO_MAX_ZIJDE / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * schaal));
    canvas.height = Math.max(1, Math.round(bitmap.height * schaal));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("De foto kon niet worden verwerkt.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", PDF_JPEG_KWALITEIT));
    if (!jpeg) throw new Error("De foto kon niet worden verwerkt.");
    if (schaal === 1 && bestand.type === "image/jpeg" && bestand.size <= MAX_FOTO_BYTES) {
      const bron = await bestand.arrayBuffer().catch(() => null);
      const origineel = bron && verliesvrijeAfstappingPdfJpeg(new Uint8Array(bron), bitmap.width, bitmap.height, jpeg.size);
      if (origineel) return { data: origineel, type: "jpg" as const };
    }
    return { data: new Uint8Array(await jpeg.arrayBuffer()), type: "jpg" as const };
  } finally {
    bitmap.close();
  }
}

async function laadAsset(pad: string) {
  const antwoord = await fetch(pad);
  if (!antwoord.ok) throw new Error("De briefhoofding of het lettertype kon niet worden geladen.");
  return antwoord.arrayBuffer();
}

export async function downloadAfstappingPdf(
  gegevens: Omit<AfstappingPdfGegevens, "fotos">,
  fotos: FotoConcept[],
  onFoto?: (nummer: number, totaal: number) => void,
): Promise<void> {
  const [hoofding, letterbron] = await Promise.all([laadAsset(AFSTAPPING_PDF_HOOFDING_PAD), laadAsset(ROKEN_PDF_SJABLOON_PAD)]);
  await controleerRokenPdfSjabloonIntegriteit(letterbron);
  let volgnummer = 0;
  const bytes = await maakAfstappingPdfBuffer(hoofding, letterbron, {
    ...gegevens,
    fotos: fotos.map((foto) => {
      const titel = foto.categorie === "DOSSIER" ? `Foto ${++volgnummer}` : ARBEIDSMIDDEL_FOTOS[foto.categorie];
      return {
        categorie: foto.categorie, omschrijving: foto.omschrijving, markeringen: foto.markeringen, pijlen: foto.pijlen,
        laadBeeld: async () => {
          try { return await laadBeeld(foto); }
          catch { throw new Error(`${titel} kon niet worden ingelezen. Controleer het bestand en probeer opnieuw.`); }
        },
      };
    }),
  }, onFoto);
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = maakAfstappingPdfBestandsnaam(gegevens.basis.flow, gegevens.basis.onderneming);
  document.body.append(link);
  link.click();
  link.remove();
  // Geef mobiele browsers de tijd het bestand over te nemen.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
