import { useEffect, useRef } from "react";

import { ARBEIDSMIDDEL_FOTOS, isAfstappingFotobestand, MAX_DOSSIERFOTOS, type AfstappingFotoCategorie, type FotoConcept } from "@/lib/afstapping-fotos";

export function useFotoBestanden() {
  const lokaleUrls = useRef(new Set<string>());
  useEffect(() => {
    const urls = lokaleUrls.current;
    return () => { urls.forEach((url) => URL.revokeObjectURL(url)); urls.clear(); };
  }, []);

  function geefFotoUrlVrij(url: string) {
    if (lokaleUrls.current.delete(url)) URL.revokeObjectURL(url);
  }

  function maakFotoConcepten(bestanden: File[], fotos: FotoConcept[], categorie: AfstappingFotoCategorie) {
    const fotobestanden = bestanden.filter(isAfstappingFotobestand);
    const aantal = fotos.filter((foto) => foto.categorie === categorie).length;
    const ruimte = Math.max(0, (categorie === "DOSSIER" ? MAX_DOSSIERFOTOS : 1) - aantal);
    const meldingen: string[] = [];
    if (fotobestanden.length < bestanden.length) meldingen.push("Niet-ondersteunde bestanden zijn overgeslagen. Kies een foto, bijvoorbeeld JPG, PNG of WebP.");
    if (fotobestanden.length > ruimte) meldingen.push(`Er passen nog ${ruimte} extra foto’s.`);
    const toegevoegd: FotoConcept[] = fotobestanden.slice(0, ruimte).map((bestand) => {
      const url = URL.createObjectURL(bestand);
      lokaleUrls.current.add(url);
      return {
        id: crypto.randomUUID(), categorie, url, bestand,
        omschrijving: categorie === "DOSSIER" ? "" : ARBEIDSMIDDEL_FOTOS[categorie],
        markeringen: [], pijlen: [],
      };
    });
    return { toegevoegd, fout: meldingen.join(" ") };
  }

  return { maakFotoConcepten, geefFotoUrlVrij };
}
