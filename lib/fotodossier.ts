export const MAX_FOTODOSSIER_ADRES = 300;
export const MAX_FOTODOSSIER_FLOW = 32;
export type FotodossierBasis = { adres: string; datum: string; flow: string };

export function fotodossierHref(id: string) {
  return `/fotodossier?id=${encodeURIComponent(id)}`;
}

export function valideerFotodossierBasis(waarde: unknown, alsConcept = false): { basis: FotodossierBasis } | { fout: string; veld?: keyof FotodossierBasis } {
  if (!waarde || typeof waarde !== "object") return { fout: "Controleer de gegevens van het fotodossier." };
  const { adres, datum, flow } = waarde as Record<string, unknown>;
  if (typeof adres !== "string" || (!alsConcept && !adres.trim()) || adres.length > MAX_FOTODOSSIER_ADRES || /\p{Cc}/u.test(adres)) {
    return { fout: "Vul de locatie van de foto’s in.", veld: "adres" };
  }
  if (typeof datum !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(datum) || datum.startsWith("0000")) {
    return { fout: "Kies een geldige datum voor de foto’s.", veld: "datum" };
  }
  const datumObject = new Date(`${datum}T00:00:00Z`);
  if (!Number.isFinite(datumObject.valueOf()) || datumObject.toISOString().slice(0, 10) !== datum) {
    return { fout: "Kies een geldige datum voor de foto’s.", veld: "datum" };
  }
  if (typeof flow !== "string" || flow.length > MAX_FOTODOSSIER_FLOW || /\p{Cc}/u.test(flow)) {
    return { fout: "Controleer het flownummer.", veld: "flow" };
  }
  return { basis: { adres: adres.trim(), datum, flow: flow.trim() } };
}
