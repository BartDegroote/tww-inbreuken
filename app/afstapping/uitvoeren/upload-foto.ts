import {
  afstappingFotoUrl,
  FOTO_MIMETYPES,
  MAX_FOTO_BYTES,
} from "@/lib/afstapping-fotos";

import type { FotoConcept } from "@/lib/afstapping-fotos";

async function maakUpload(bestand: File): Promise<Blob> {
  if (bestand.size <= MAX_FOTO_BYTES && FOTO_MIMETYPES.includes(bestand.type)) return bestand;

  const bitmap = await createImageBitmap(bestand).catch(() => {
    throw new Error("Dit beeld kan niet worden geopend. Kies een JPG-, PNG- of WebP-foto.");
  });
  try {
    const schaal = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * schaal));
    canvas.height = Math.max(1, Math.round(bitmap.height * schaal));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Deze foto kon niet worden verwerkt.");

    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob || blob.size > MAX_FOTO_BYTES) throw new Error("Deze foto kon niet voldoende worden verkleind.");
    return blob;
  } finally {
    bitmap.close();
  }
}

export async function uploadAfstappingFoto(afstappingId: string, foto: FotoConcept) {
  if (!foto.bestand) return;
  const bestand = await maakUpload(foto.bestand);
  const formulier = new FormData();
  formulier.set("foto", bestand, "foto");
  formulier.set("categorie", foto.categorie);
  formulier.set("omschrijving", foto.omschrijving);
  formulier.set("markeringen", JSON.stringify(foto.markeringen));
  formulier.set("pijlen", JSON.stringify(foto.pijlen));
  if (foto.rotatie !== undefined) formulier.set("rotatie", String(foto.rotatie));

  const antwoord = await fetch(afstappingFotoUrl(afstappingId, foto.id), { method: "POST", body: formulier });
  if (!antwoord.ok) {
    const resultaat = await antwoord.json().catch(() => null);
    throw new Error(typeof resultaat?.fout === "string" ? resultaat.fout : "De upload is niet gelukt.");
  }
}
