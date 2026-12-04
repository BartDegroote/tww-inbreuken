export const MAX_FLOW_VOLGNUMMER_TEKENS = 8;
export const MAX_ONDERNEMINGSNAAM_TEKENS = 100;

export type RokenLocatieType = "adres" | "autosnelweg";
export type RokenVoertuigType = "bestelwagen" | "dienstwagen" | "vrachtwagen" | "taxi";

const veldlimieten = {
  onderneming: MAX_ONDERNEMINGSNAAM_TEKENS,
  straatEnNummer: 70,
  postcode: 4,
  plaats: 40,
  kboNummer: 12,
  flowJaar: 4,
  flowNummer: MAX_FLOW_VOLGNUMMER_TEKENS,
  locatieStraat: 70,
  locatiePostcode: 4,
  locatiePlaats: 40,
  autosnelweg: 8,
  autosnelwegPlaats: 40,
  autosnelwegPostcode: 4,
  vaststellingsDatum: 10,
  tijdstip: 5,
  plaatEerste: 1,
  plaatLetters: 3,
  plaatCijfers: 3,
} as const;

type TekstVeld = keyof typeof veldlimieten;

export type RokenConceptFormulier = Record<TekstVeld, string> & {
  locatieType: RokenLocatieType;
  voertuigType: RokenVoertuigType;
};

export type RokenConceptSamenvatting = { id: string; flow: string; nummerplaat: string };
export type RokenConceptGeopend = RokenConceptSamenvatting & { formulier: RokenConceptFormulier };
export type RokenConceptBewaarResultaat = { concept: RokenConceptSamenvatting } | { fout: string; bestaandId?: string };
export type RokenConceptWisResultaat = { gewist: true } | { fout: string };

export function isRokenConceptId(waarde: unknown): waarde is string {
  return typeof waarde === "string" && /^[a-z0-9]{20,40}$/.test(waarde);
}

export function rokenConceptHref(id: string) {
  return `/105-roken?concept=${encodeURIComponent(id)}`;
}

export function leesRokenConceptFormulier(invoer: unknown): RokenConceptFormulier | null {
  if (!invoer || typeof invoer !== "object" || Array.isArray(invoer)) return null;
  const waarden = invoer as Record<string, unknown>;
  const { locatieType, voertuigType } = waarden;
  if (locatieType !== "adres" && locatieType !== "autosnelweg") return null;
  if (voertuigType !== "bestelwagen" && voertuigType !== "dienstwagen" && voertuigType !== "vrachtwagen" && voertuigType !== "taxi") return null;

  const tekstvelden = {} as Record<TekstVeld, string>;
  for (const veld of Object.keys(veldlimieten) as TekstVeld[]) {
    const waarde = waarden[veld];
    if (typeof waarde !== "string" || waarde.length > veldlimieten[veld] || /\p{Cc}/u.test(waarde)) return null;
    tekstvelden[veld] = waarde;
  }
  if (![tekstvelden.postcode, tekstvelden.locatiePostcode, tekstvelden.autosnelwegPostcode].every((waarde) => /^\d{0,4}$/.test(waarde))) return null;
  if (!/^\d{0,4}(?:\.\d{1,3})?(?:\.\d{1,3})?$/.test(tekstvelden.kboNummer)) return null;
  if (!/^[A-Z\d]*$/.test(tekstvelden.autosnelweg)) return null;
  if (tekstvelden.tijdstip && !/^([01]\d|2[0-3]):[0-5]\d$/.test(tekstvelden.tijdstip)) return null;
  if (tekstvelden.vaststellingsDatum) {
    const tekst = tekstvelden.vaststellingsDatum;
    const datum = new Date(`${tekst}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tekst) || !Number.isFinite(datum.valueOf()) || datum.toISOString().slice(0, 10) !== tekst) return null;
  }

  return { ...tekstvelden, locatieType, voertuigType };
}

export function rokenConceptKenmerken(formulier: RokenConceptFormulier): { flow: string; nummerplaat: string } | { fout: string } {
  if (!/^\d{4}$/.test(formulier.flowJaar) || !/^\d{1,8}$/.test(formulier.flowNummer)) {
    return { fout: "Vul eerst het volledige flownummer in." } as const;
  }
  const eersteGeldig = formulier.voertuigType === "taxi" ? formulier.plaatEerste === "T" : /^\d$/.test(formulier.plaatEerste);
  if (!eersteGeldig || !/^[A-Z]{3}$/.test(formulier.plaatLetters) || !/^\d{3}$/.test(formulier.plaatCijfers)) {
    return { fout: "Vul eerst de volledige nummerplaat in." } as const;
  }
  return { flow: `02/${formulier.flowJaar}/${formulier.flowNummer}`, nummerplaat: `${formulier.plaatEerste}-${formulier.plaatLetters}-${formulier.plaatCijfers}` };
}

export function maakRokenLeasingmail(flow: string, nummerplaat: string, naam: string) {
  const onderwerp = `Vraag om identificatie leasingnemer – ${nummerplaat} – ref. ${flow}`;
  const tekst = [
    "Geachte heer, mevrouw,",
    `In het kader van een onderzoek door onze inspectiedienst heb ik de Kruispuntbank van de Voertuigen (KBV) geraadpleegd. Uit deze raadpleging blijkt dat het voertuig met nummerplaat ${nummerplaat} op naam van uw onderneming is ingeschreven.`,
    "Gelet op uw activiteiten als leasingmaatschappij vermoed ik dat dit voertuig in het kader van een leasing- of huurovereenkomst ter beschikking wordt gesteld van een derde.",
    "Mag ik u vragen om mij de identificatiegegevens van de leasingnemer of huurder van dit voertuig over te maken? Indien dit een onderneming betreft, ontvang ik graag de maatschappelijke benaming en het ondernemingsnummer. Daarnaast ontvang ik graag het merk en type van het voertuig.",
    "Deze informatie wordt opgevraagd op grond van artikel 25 van het Sociaal Strafwetboek, dat de sociaal inspecteurs de bevoegdheid verleent om alle inlichtingen in te winnen die zij noodzakelijk achten om na te gaan of de wetgeving waarop zij toezicht uitoefenen daadwerkelijk wordt nageleefd.",
    "Alvast bedankt voor uw medewerking.",
    ["Met vriendelijke groeten,", naam.trim()].filter(Boolean).join("\n"),
  ].join("\n\n");
  return { onderwerp, tekst };
}
