import { useRef, type Dispatch, type SetStateAction } from "react";

import { bewaarAfstappingFotovolgorde } from "@/app/afstapping/actions";
import { uploadAfstappingFoto } from "@/app/afstapping/uitvoeren/upload-foto";
import { afstappingFotoUrl, ARBEIDSMIDDEL_FOTOS, type AfstappingFoto, type AfstappingFotoWijziging, type FotoConcept } from "@/lib/afstapping-fotos";

function metaSleutel(foto: AfstappingFoto) {
  return JSON.stringify([foto.omschrijving.trim(), foto.markeringen, foto.pijlen, foto.rotatie ?? 0]);
}

export function laadFotoConcepten(dossierId: string, fotos: AfstappingFoto[]): FotoConcept[] {
  return fotos.map((foto) => ({ ...foto, url: afstappingFotoUrl(dossierId, foto.id) }));
}

export function useFotoOpslag(initieleFotos: AfstappingFoto[], setFotos: Dispatch<SetStateAction<FotoConcept[]>>, geefFotoUrlVrij: (url: string) => void) {
  const uploadsGestart = useRef(new Set<string>());
  const verwijderdeIds = useRef(new Set<string>());
  const volgordeGewijzigd = useRef(false);
  const bewaardeMeta = useRef<Map<string, string> | null>(null);
  if (bewaardeMeta.current === null) bewaardeMeta.current = new Map(initieleFotos.map((foto) => [foto.id, metaSleutel(foto)]));

  function planMetadata(fotos: FotoConcept[]) {
    const aangepast = fotos.filter((foto) => !foto.bestand && bewaardeMeta.current?.get(foto.id) !== metaSleutel(foto));
    const wijzigingen: AfstappingFotoWijziging[] = aangepast.map(({ id, categorie, omschrijving, markeringen, pijlen, rotatie }) => ({
      id, ...(categorie === "DOSSIER" && { omschrijving: omschrijving.trim() }), markeringen, pijlen, rotatie,
    }));
    const teVerwijderen = [...verwijderdeIds.current];
    return { wijzigingen, teVerwijderen, bevestig() {
      for (const id of teVerwijderen) { verwijderdeIds.current.delete(id); bewaardeMeta.current?.delete(id); uploadsGestart.current.delete(id); }
      for (const foto of aangepast) bewaardeMeta.current?.set(foto.id, metaSleutel(foto));
    } };
  }

  function markeerVerwijderd(foto: FotoConcept) {
    if (!foto.bestand || uploadsGestart.current.has(foto.id)) verwijderdeIds.current.add(foto.id);
  }

  async function uploadFotoBestanden(dossierId: string, fotos: FotoConcept[], onStatus: (melding: string) => void): Promise<string | undefined> {
    const dossierfotos = fotos.filter((foto) => foto.categorie === "DOSSIER");
    const uploads = fotos.filter((foto) => foto.bestand);
    for (const [index, foto] of uploads.entries()) {
      onStatus(`Foto’s opslaan: ${index + 1} / ${uploads.length}`);
      uploadsGestart.current.add(foto.id);
      try {
        await uploadAfstappingFoto(dossierId, foto);
      } catch (error) {
        const titel = foto.categorie === "DOSSIER" ? `Foto ${dossierfotos.indexOf(foto) + 1}` : ARBEIDSMIDDEL_FOTOS[foto.categorie];
        return `${titel}: ${error instanceof Error ? error.message : "Upload mislukt."}`;
      }
      uploadsGestart.current.delete(foto.id);
      bewaardeMeta.current?.set(foto.id, metaSleutel(foto));
      setFotos((huidig) => huidig.map((item) => item.id === foto.id ? { ...item, bestand: undefined, url: afstappingFotoUrl(dossierId, foto.id) } : item));
      geefFotoUrlVrij(foto.url);
    }

  }

  function voegBewaardeFotosToe(dossierId: string, fotos: AfstappingFoto[]) {
    if (!fotos.length) return;
    for (const foto of fotos) bewaardeMeta.current?.set(foto.id, metaSleutel(foto));
    setFotos((huidig) => [...huidig, ...laadFotoConcepten(dossierId, fotos)]);
  }

  async function bewaarFotoBestanden(dossierId: string, fotos: FotoConcept[], onStatus: (melding: string) => void): Promise<string | undefined> {
    const uploadfout = await uploadFotoBestanden(dossierId, fotos, onStatus);
    if (uploadfout) return `${uploadfout} De eerdere wijzigingen zijn bewaard.`;
    if (volgordeGewijzigd.current) {
      const dossierfotos = fotos.filter((foto) => foto.categorie === "DOSSIER");
      const resultaat = await bewaarAfstappingFotovolgorde(dossierId, dossierfotos.map(({ id }) => id))
        .catch(() => ({ fout: "Probeer opnieuw op te slaan." }));
      if (resultaat?.fout) return `De foto’s zijn opgeslagen, maar de fotovolgorde niet. ${resultaat.fout}`;
      volgordeGewijzigd.current = false;
    }
  }

  return {
    planMetadata, markeerVerwijderd, markeerVolgordeGewijzigd: () => { volgordeGewijzigd.current = true; },
    bewaarFotoBestanden, uploadFotoBestanden, voegBewaardeFotosToe,
  };
}
