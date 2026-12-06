"use server";

import { revalidatePath } from "next/cache";

import { valideerArbeidsauditoraat, type AfstappingArbeidsauditoraat } from "@/lib/afstapping-arbeidsauditoraat";
import { leesAfstappingDocumenten, valideerAfstappingDocumenten, type AfstappingDocument } from "@/lib/afstapping-documenten";
import {
  FOTO_ID_PATROON,
  leesFotoMarkeringen,
  leesFotoPijlen,
  MAX_ARBEIDSMIDDEL_VELD,
  MAX_DOSSIERFOTOS,
  MAX_FOTO_OMSCHRIJVING,
  MAX_ONGEVALSOMSCHRIJVING,
  type AfstappingFotoWijziging,
} from "@/lib/afstapping-fotos";
import {
  leesOmgevingscheck,
  MAX_OMGEVINGSNOTITIE,
  type Omgevingscheck,
} from "@/lib/afstapping-omgeving";
import { valideerAfstappingOndernemingen, type AfstappingOnderneming } from "@/lib/afstapping-ondernemingen";
import { valideerAfstappingPersonen, type AfstappingPersoon } from "@/lib/afstapping-personen";
import { schrijfAfstappingFotovolgorde } from "@/lib/afstapping-fotovolgorde";
import { verwerkAfstappingPrullenmand, type PrullenmandOpdracht } from "@/lib/afstapping-prullenmand";
import { ontsleutelRrn, versleutelRrn } from "@/lib/afstapping-rrn-beveiliging";
import { vereisGebruiker } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatteerRrn, normaliseerRrn } from "@/lib/rijksregisternummer";

export type AfstappingOpmerking = { id: string; tekst: string };
export type Slachtoffergegevens = {
  voornaam: string;
  naam: string;
  ongevalsdatum: string;
  rrn?: string;
};
export type AfstappingAanvulling = {
  ongevalsomschrijving: string;
  merkType: string;
  serienummer: string;
  omgevingscheck: Omgevingscheck;
  werkgeverGeinformeerd: boolean;
  ondernemingen: AfstappingOnderneming[];
  ontvangenDocumenten: AfstappingDocument[];
  arbeidsauditoraat: AfstappingArbeidsauditoraat;
};

type OptioneleOpslagvelden = "ontvangenDocumenten" | "arbeidsauditoraat";
type AfstappingOpslagAanvulling = Omit<AfstappingAanvulling, OptioneleOpslagvelden> &
  Partial<Pick<AfstappingAanvulling, OptioneleOpslagvelden>>;

function geldigeDatum(datum: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(datum);
}

function normaliseerOpmerkingen(opmerkingen: AfstappingOpmerking[]) {
  if (opmerkingen.length > 50) throw new Error("Je kunt maximaal 50 opmerkingen toevoegen.");

  return opmerkingen
    .map((opmerking) => ({ tekst: opmerking.tekst.trim() }))
    .filter((opmerking) => opmerking.tekst)
    .map((opmerking) => {
      if (opmerking.tekst.length > 2_000) {
        throw new Error("Een opmerking mag maximaal 2.000 tekens bevatten.");
      }
      return opmerking;
    });
}

export async function maakAfstapping(input: {
  onderneming: string;
  adres: string;
  afstappingsdatum: string;
  flow: string;
}): Promise<string> {
  const gebruiker = await vereisGebruiker();
  const onderneming = input.onderneming.trim();
  const adres = input.adres.trim();
  const afstappingsdatum = input.afstappingsdatum.trim();
  const flow = input.flow.trim();

  if (!onderneming || !adres || !afstappingsdatum || !flow) {
    throw new Error("Vul alle gegevens van de afstapping in.");
  }
  if (!geldigeDatum(afstappingsdatum)) throw new Error("Controleer de datum van de afstapping.");
  if (!/^02\/\d{4}\/\d+$/.test(flow)) throw new Error("Controleer het flownummer.");

  const afstapping = await prisma.afstapping.create({
    data: { onderneming, adres, afstappingsdatum, flow, gebruikerId: gebruiker.id },
    select: { id: true },
  });

  revalidatePath("/afstapping");
  return afstapping.id;
}

export async function toonSlachtofferRrn(afstappingId: string): Promise<{ rrn: string } | { fout: string }> {
  const gebruiker = await vereisGebruiker();
  const afstapping = await prisma.afstapping.findFirst({
    where: { id: afstappingId, gebruikerId: gebruiker.id },
    select: { slachtofferRrnVersleuteld: true },
  });
  if (!afstapping?.slachtofferRrnVersleuteld) return { fout: "Geen bewaard rijksregisternummer gevonden." };

  try {
    return { rrn: formatteerRrn(ontsleutelRrn(afstapping.slachtofferRrnVersleuteld, afstappingId)) };
  } catch {
    return { fout: "Het bewaarde rijksregisternummer kan niet worden geopend." };
  }
}

export async function wijzigAfstappingPrullenmand(afstappingId: string, opdracht: PrullenmandOpdracht) {
  const gebruiker = await vereisGebruiker();
  const resultaat = await verwerkAfstappingPrullenmand(prisma, gebruiker.id, afstappingId, opdracht);
  if (resultaat.gelukt) {
    revalidatePath("/afstapping");
    revalidatePath("/afstapping/uitvoeren");
  }
  return resultaat;
}

export async function bewaarAfstapping(
  afstappingId: string,
  slachtoffer: Slachtoffergegevens,
  personen: AfstappingPersoon[],
  opmerkingen: AfstappingOpmerking[],
  aanvulling: AfstappingOpslagAanvulling,
  fotoWijzigingen: AfstappingFotoWijziging[],
  verwijderdeFotoIds: string[],
): Promise<{ fout: string; paneel: "personen" | "slachtoffer" | "ondernemingen" | "documenten" | "arbeidsauditoraat" } | undefined> {
  const gebruiker = await vereisGebruiker();
  const slachtofferVoornaam = slachtoffer.voornaam.trim();
  const slachtofferNaam = slachtoffer.naam.trim();
  const ongevalsdatum = slachtoffer.ongevalsdatum.trim();
  if (
    slachtofferVoornaam.length > 100 ||
    slachtofferNaam.length > 100 ||
    (ongevalsdatum && !geldigeDatum(ongevalsdatum))
  ) {
    throw new Error("Controleer de slachtoffergegevens.");
  }

  let slachtofferRrnVersleuteld: string | null | undefined;
  if (slachtoffer.rrn !== undefined) {
    if (typeof slachtoffer.rrn !== "string") return { fout: "Ongeldig rijksregisternummer.", paneel: "slachtoffer" };
    const rrn = slachtoffer.rrn.trim();
    if (!rrn) {
      slachtofferRrnVersleuteld = null;
    } else {
      const cijfers = rrn.length <= 64 && normaliseerRrn(rrn);
      if (!cijfers) return { fout: "Controleer het rijksregisternummer: het moet 11 geldige cijfers bevatten.", paneel: "slachtoffer" };
      try {
        slachtofferRrnVersleuteld = versleutelRrn(cijfers, afstappingId);
      } catch {
        return { fout: "De beveiligde opslag voor rijksregisternummers is nog niet beschikbaar.", paneel: "slachtoffer" };
      }
    }
  }

  const ongevalsomschrijving = aanvulling.ongevalsomschrijving.trim();
  const merkType = aanvulling.merkType.trim();
  const serienummer = aanvulling.serienummer.trim();
  const omgevingscheck = leesOmgevingscheck(aanvulling.omgevingscheck);
  for (const punt of Object.values(omgevingscheck)) {
    punt.notitie = punt.notitie.trim();
    if (punt.notitie.length > MAX_OMGEVINGSNOTITIE) throw new Error("Een omgevingsnotitie is te lang.");
  }
  if (
    ongevalsomschrijving.length > MAX_ONGEVALSOMSCHRIJVING ||
    merkType.length > MAX_ARBEIDSMIDDEL_VELD ||
    serienummer.length > MAX_ARBEIDSMIDDEL_VELD
  ) throw new Error("Controleer de ongevalsomschrijving en de arbeidsmiddelgegevens.");

  const fotogegevens = fotoWijzigingen.map(({ id, omschrijving, markeringen, pijlen }) => ({
    id,
    omschrijving: omschrijving?.trim(),
    markeringen: leesFotoMarkeringen(markeringen),
    pijlen: pijlen === undefined ? undefined : leesFotoPijlen(pijlen),
  }));
  if (
    fotogegevens.length > MAX_DOSSIERFOTOS + 2 || verwijderdeFotoIds.length > MAX_DOSSIERFOTOS + 2 ||
    verwijderdeFotoIds.some((id) => !FOTO_ID_PATROON.test(id)) ||
    fotogegevens.some(({ id, omschrijving, markeringen, pijlen }) =>
      !FOTO_ID_PATROON.test(id) || !markeringen || pijlen === null ||
      (omschrijving !== undefined && (!omschrijving || omschrijving.length > MAX_FOTO_OMSCHRIJVING)))
  ) throw new Error("Controleer de foto’s en hun bijschriften en markeringen.");

  const validatieOndernemingen = valideerAfstappingOndernemingen(aanvulling.ondernemingen);
  if ("fout" in validatieOndernemingen) return { fout: validatieOndernemingen.fout, paneel: "ondernemingen" };
  const { ondernemingen } = validatieOndernemingen;
  const ondernemingIds = new Set(ondernemingen.map(({ id }) => id));
  const validatiePersonen = valideerAfstappingPersonen(personen, ondernemingIds);
  if ("fout" in validatiePersonen) return { fout: validatiePersonen.fout, paneel: "personen" };
  const ontmoetePersonen = validatiePersonen.personen;
  const validatieDocumenten = aanvulling.ontvangenDocumenten === undefined ? undefined
    : valideerAfstappingDocumenten(aanvulling.ontvangenDocumenten, ondernemingIds);
  if (validatieDocumenten && "fout" in validatieDocumenten) return { fout: validatieDocumenten.fout, paneel: "documenten" };
  const auditoraat = aanvulling.arbeidsauditoraat === undefined ? undefined : valideerArbeidsauditoraat(aanvulling.arbeidsauditoraat);
  if (auditoraat && "fout" in auditoraat) return { fout: auditoraat.fout, paneel: "arbeidsauditoraat" };
  const andereOpmerkingen = normaliseerOpmerkingen(opmerkingen);
  const opslagfout = await prisma.$transaction(async (transactie) => {
    if (!validatieDocumenten) {
      // Een tabblad van vóór de update stuurt dit veld niet mee. Laat de
      // bewaarde lijst staan en voorkom dat haar afzenders worden verwijderd.
      const [bewaard] = await transactie.$queryRaw<{ ontvangenDocumenten: unknown }[]>`
        SELECT "ontvangenDocumenten" FROM "Afstapping"
        WHERE id = ${afstappingId} AND "gebruikerId" = ${gebruiker.id} AND "verwijderdOp" IS NULL
        FOR UPDATE
      `;
      if (!bewaard) throw new Error("Afstapping niet gevonden.");
      if (leesAfstappingDocumenten(bewaard.ontvangenDocumenten).some(({ ondernemingId }) => !ondernemingIds.has(ondernemingId))) {
        return {
          fout: "Een onderneming is gekoppeld aan een opgeslagen document. Behoud die onderneming om vanuit dit tabblad op te slaan.",
          paneel: "ondernemingen" as const,
        };
      }
    }

    const resultaat = await transactie.afstapping.updateMany({
      where: { id: afstappingId, gebruikerId: gebruiker.id, verwijderdOp: null },
      data: {
        slachtofferVoornaam: slachtofferVoornaam || null,
        slachtofferNaam: slachtofferNaam || null,
        ...(slachtofferRrnVersleuteld !== undefined && { slachtofferRrnVersleuteld }),
        ongevalsdatum: ongevalsdatum || null,
        ongevalsomschrijving,
        arbeidsmiddelMerkType: merkType,
        arbeidsmiddelSerienummer: serienummer,
        omgevingscheck,
        werkgeverGeinformeerd: aanvulling.werkgeverGeinformeerd === true,
        ontmoetePersonen,
        betrokkenOndernemingen: ondernemingen,
        ...(validatieDocumenten && { ontvangenDocumenten: validatieDocumenten.documenten }),
        ...(auditoraat && {
          arbeidsauditoraatAfdeling: auditoraat.keuze.afdeling || null,
          arbeidsauditoraatNaam: auditoraat.keuze.naam || null,
        }),
        andereOpmerkingen,
      },
    });
    if (resultaat.count === 0) throw new Error("Afstapping niet gevonden.");
    if (verwijderdeFotoIds.length > 0) {
      await transactie.afstappingFoto.deleteMany({
        where: { afstappingId, id: { in: verwijderdeFotoIds } },
      });
    }
    if (fotogegevens.length > 0) {
      await Promise.all(fotogegevens.map(({ id, omschrijving, markeringen, pijlen }) =>
        transactie.afstappingFoto.updateMany({
          where: { id, afstappingId, ...(omschrijving !== undefined && { categorie: "DOSSIER" }) },
          data: { omschrijving, markeringen: markeringen ?? [], ...(pijlen != null && { pijlen }) },
        }),
      ));
    }
  });
  if (opslagfout) return opslagfout;

  revalidatePath("/afstapping");
  revalidatePath("/afstapping/uitvoeren");
}

export async function bewaarAfstappingFotovolgorde(afstappingId: string, fotoIds: string[]) {
  const gebruiker = await vereisGebruiker();
  return prisma.$transaction((transactie) =>
    schrijfAfstappingFotovolgorde(transactie, afstappingId, gebruiker.id, fotoIds),
  );
}
