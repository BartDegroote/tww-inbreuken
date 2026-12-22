import { fotodossierHref } from "./fotodossier";
import { rokenConceptHref, type RokenConceptSamenvatting } from "./roken-concept";

type Basis = { id: string; flow: string; gewijzigdOp: Date };
type Inspectie = Basis & { onderneming: string; inspectiedatum: string; _count: { inbreuken: number } };
type Afstapping = Basis & { onderneming: string; adres: string; afstappingsdatum: string; losFotodossier: boolean; verwijderdOp: Date | null; _count: { fotos: number } };
type RokenConcept = RokenConceptSamenvatting & Pick<Basis, "gewijzigdOp">;

type Dossier = Basis & {
  type: "Inspectie" | "Afstapping" | "105 - roken" | "Fotodossier";
  naam: string;
  details: string;
  href: string;
  verwijderdOp?: string;
};

function formatteerDatum(datum: string): string {
  const delen = datum.split("-");
  return delen.length === 3 ? `${delen[2]}/${delen[1]}/${delen[0]}` : datum;
}

export function maakDossierOverzicht(inspecties: Inspectie[], afstappingen: Afstapping[], rokenConcepten: RokenConcept[]): Dossier[] {
  const dossiers: Dossier[] = [
    ...inspecties.map(({ id, flow, onderneming, inspectiedatum, gewijzigdOp, _count }): Dossier => ({
      id, flow, gewijzigdOp, type: "Inspectie", naam: onderneming,
      details: `${formatteerDatum(inspectiedatum)} · ${_count.inbreuken} inbreuk${_count.inbreuken === 1 ? "" : "en"}`,
      href: `/inspecties/uitvoeren?id=${encodeURIComponent(id)}`,
    })),
    ...afstappingen.map(({ id, flow, onderneming, adres, afstappingsdatum, gewijzigdOp, losFotodossier, verwijderdOp, _count }): Dossier => losFotodossier ? ({
      id, flow, gewijzigdOp, type: "Fotodossier", naam: adres || "Fotodossier zonder locatie",
      details: `${formatteerDatum(afstappingsdatum)} · ${_count.fotos} foto${_count.fotos === 1 ? "" : "’s"}`,
      href: fotodossierHref(id), verwijderdOp: verwijderdOp?.toISOString(),
    }) : ({
      id, flow, gewijzigdOp, type: "Afstapping", naam: onderneming, details: formatteerDatum(afstappingsdatum),
      href: `/afstapping/uitvoeren?id=${encodeURIComponent(id)}`, verwijderdOp: verwijderdOp?.toISOString(),
    })),
    ...rokenConcepten.map(({ id, flow, nummerplaat, gewijzigdOp }): Dossier => ({
      id, flow, gewijzigdOp, type: "105 - roken", naam: nummerplaat, details: "Leasingconcept",
      href: rokenConceptHref(id),
    })),
  ];
  return dossiers.sort((a, b) => b.gewijzigdOp.getTime() - a.gewijzigdOp.getTime());
}
