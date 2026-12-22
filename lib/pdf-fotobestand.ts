import { MAX_FOTO_BYTES } from "./afstapping-fotos";
import { verliesvrijeAfstappingPdfJpeg } from "./afstapping-pdf-jpeg";

// Ongeveer 300 ppi op A4 over de lange zijde, zonder kleine bronnen op te schalen.
export async function laadPdfFoto(foto: { bestand?: Blob; url?: string }) {
  let bestand = foto.bestand;
  if (!bestand && foto.url) {
    const antwoord = await fetch(foto.url, { cache: "no-store" });
    if (!antwoord.ok) throw new Error("De foto kon niet worden opgehaald.");
    bestand = await antwoord.blob();
  }
  if (!bestand) throw new Error("Geen fotobestand gevonden.");
  const bitmap = await createImageBitmap(bestand);
  try {
    const canvas = document.createElement("canvas");
    const schaal = Math.min(1, 3200 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * schaal));
    canvas.height = Math.max(1, Math.round(bitmap.height * schaal));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("De foto kon niet worden verwerkt.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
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
