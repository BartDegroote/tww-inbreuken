import { MAX_FLOW_VOLGNUMMER_TEKENS } from "./roken-concept";
import { maakInspectieBestandsstam } from "./inspectie-bestandsnaam";

export const SCHRIJVEN_AFZENDER = { naam: "Bart Degroote", titel: "Sociaal inspecteur" } as const;
export const SCHRIJVEN_BRIEFTYPES = [
  { code: "202", naam: "Opvragen van bijkomende inlichtingen" },
] as const;
export const MAX_BRIEFFOTOS = 4;

export const SCHRIJVEN_MAX_LENGTES = {
  onderneming: 200,
  persoon: 150,
  straat: 200,
  huisnummer: 30,
  postcode: 12,
  plaats: 150,
  onderwerp: 250,
  inhoud: 15_000,
};

export type SchrijvenGegevens = Record<keyof typeof SCHRIJVEN_MAX_LENGTES, string> & { flow?: string; brieftype: string };
export const SCHRIJVEN_VERPLICHT = ["onderneming", "straat", "huisnummer", "postcode", "plaats", "onderwerp", "inhoud"] as const;

const brusselseDatum = new Intl.DateTimeFormat("nl-BE", {
  timeZone: "Europe/Brussels", day: "2-digit", month: "2-digit", year: "numeric",
});

export function schrijvenDatum(datum = new Date()): string {
  const delen = brusselseDatum.formatToParts(datum);
  return ["day", "month", "year"].map((type) => delen.find((deel) => deel.type === type)?.value).join("/");
}

export function schrijvenKenmerk(jaar: string, volgnummer: string): string {
  if (!volgnummer) return "";
  if (!/^\d{4}$/.test(jaar) || !/^\d+$/.test(volgnummer) || volgnummer.length > MAX_FLOW_VOLGNUMMER_TEKENS) {
    throw new Error("Vul bij Ons kenmerk een jaartal met vier cijfers en een geldig volgnummer in, of laat het volgnummer leeg.");
  }
  return `02/${jaar}/${volgnummer}`;
}

export function normaliseerSchrijven(gegevens: SchrijvenGegevens): SchrijvenGegevens {
  return {
    onderneming: schoon(gegevens.onderneming),
    persoon: schoon(gegevens.persoon),
    straat: schoon(gegevens.straat),
    huisnummer: schoon(gegevens.huisnummer),
    postcode: schoon(gegevens.postcode),
    plaats: schoon(gegevens.plaats),
    onderwerp: schoon(gegevens.onderwerp),
    inhoud: schoon(gegevens.inhoud, true),
    flow: gegevens.flow?.trim(),
    brieftype: gegevens.brieftype,
  };
}

function schoon(tekst: string, meerdereRegels = false) {
  const regels = tekst.normalize("NFC").replace(/\r\n?/g, "\n").split("\n")
    .map((regel) => regel.replace(/\p{Cc}/gu, " ").trim());
  return regels.join(meerdereRegels ? "\n" : " ").trim();
}

export function maakSchrijvenBestandsnaam({ onderneming, flow, brieftype }: Pick<SchrijvenGegevens, "flow" | "onderneming" | "brieftype">) {
  const product = SCHRIJVEN_BRIEFTYPES.find(({ code }) => code === brieftype);
  if (!product) throw new Error("Kies een geldig brieftype.");
  return `${maakInspectieBestandsstam({ flow, onderneming, productnummer: product.code })}.pdf`;
}
