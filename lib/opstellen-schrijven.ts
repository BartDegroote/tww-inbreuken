export const SCHRIJVEN_AFZENDER = { naam: "Bart Degroote", titel: "Sociaal inspecteur" } as const;

export const SCHRIJVEN_MAX_LENGTES = {
  onderneming: 200,
  persoon: 150,
  adres: 400,
  onderwerp: 250,
  inhoud: 15_000,
};

export type SchrijvenGegevens = Record<keyof typeof SCHRIJVEN_MAX_LENGTES, string>;

export function normaliseerSchrijven(gegevens: SchrijvenGegevens): SchrijvenGegevens {
  return {
    onderneming: schoon(gegevens.onderneming),
    persoon: schoon(gegevens.persoon),
    adres: schoon(gegevens.adres, true),
    onderwerp: schoon(gegevens.onderwerp),
    inhoud: schoon(gegevens.inhoud, true),
  };
}

function schoon(tekst: string, meerdereRegels = false) {
  const regels = tekst.normalize("NFC").replace(/\r\n?/g, "\n").split("\n")
    .map((regel) => regel.replace(/\p{Cc}/gu, " ").trim());
  return regels.join(meerdereRegels ? "\n" : " ").trim();
}

export function maakSchrijvenBestandsnaam(gegevens: Pick<SchrijvenGegevens, "onderwerp" | "onderneming">) {
  return [gegevens.onderwerp, gegevens.onderneming]
    .map((deel) => deel.normalize("NFC").replace(/[<>:"/\\|?*\p{Cc}]/gu, " ").replace(/\s+/gu, " ").trim().slice(0, 60).trim())
    .filter(Boolean).join(" - ").concat(".pdf");
}
