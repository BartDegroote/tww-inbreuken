"use server";

import { revalidatePath } from "next/cache";

import {
  FOTO_ID_PATROON,
  MAX_ARBEIDSMIDDEL_VELD,
  MAX_DOSSIERFOTOS,
  MAX_FOTO_OMSCHRIJVING,
  MAX_ONGEVALSOMSCHRIJVING,
} from "@/lib/afstapping-fotos";
import {
  leesOmgevingscheck,
  MAX_OMGEVINGSNOTITIE,
  type Omgevingscheck,
} from "@/lib/afstapping-omgeving";
import { vereisGebruiker } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export type Aanspreking = "HEER" | "MEVROUW" | "";
export type AfstappingPersoon = {
  id: string;
  aanspreking: Aanspreking;
  naam: string;
  functie: string;
};
export type AfstappingOpmerking = { id: string; tekst: string };
export type Slachtoffergegevens = {
  voornaam: string;
  naam: string;
  ongevalsdatum: string;
};
export type AfstappingAanvulling = {
  ongevalsomschrijving: string;
  merkType: string;
  serienummer: string;
  omgevingscheck: Omgevingscheck;
  werkgeverGeinformeerd: boolean;
};

function geldigeDatum(datum: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(datum);
}

function normaliseerPersonen(personen: AfstappingPersoon[]) {
  if (personen.length > 50) throw new Error("Je kunt maximaal 50 personen toevoegen.");

  return personen
    .map((persoon) => ({
      aanspreking:
        persoon.aanspreking === "HEER" || persoon.aanspreking === "MEVROUW"
          ? persoon.aanspreking
          : ("" as const),
      naam: persoon.naam.trim(),
      functie: persoon.functie.trim(),
    }))
    .filter((persoon) => persoon.aanspreking || persoon.naam || persoon.functie)
    .map((persoon) => {
      if (!persoon.aanspreking || !persoon.naam || !persoon.functie) {
        throw new Error("Kies voor elke persoon de aanspreking en vul naam en functie in.");
      }
      if (persoon.naam.length > 150 || persoon.functie.length > 150) {
        throw new Error("Naam en functie mogen maximaal 150 tekens bevatten.");
      }
      return persoon;
    });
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

export async function bewaarAfstapping(
  afstappingId: string,
  slachtoffer: Slachtoffergegevens,
  personen: AfstappingPersoon[],
  opmerkingen: AfstappingOpmerking[],
  aanvulling: AfstappingAanvulling,
  fotobijschriften: { id: string; omschrijving: string }[],
  verwijderdeFotoIds: string[],
): Promise<void> {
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

  const bijschriften = fotobijschriften.map(({ id, omschrijving }) => ({ id, omschrijving: omschrijving.trim() }));
  if (
    bijschriften.length > MAX_DOSSIERFOTOS || verwijderdeFotoIds.length > MAX_DOSSIERFOTOS + 2 ||
    verwijderdeFotoIds.some((id) => !FOTO_ID_PATROON.test(id)) ||
    bijschriften.some(({ id, omschrijving }) =>
      !FOTO_ID_PATROON.test(id) || !omschrijving || omschrijving.length > MAX_FOTO_OMSCHRIJVING)
  ) throw new Error("Controleer de foto’s en hun bijschriften.");

  const ontmoetePersonen = normaliseerPersonen(personen);
  const andereOpmerkingen = normaliseerOpmerkingen(opmerkingen);
  await prisma.$transaction(async (transactie) => {
    const resultaat = await transactie.afstapping.updateMany({
      where: { id: afstappingId, gebruikerId: gebruiker.id },
      data: {
        slachtofferVoornaam: slachtofferVoornaam || null,
        slachtofferNaam: slachtofferNaam || null,
        ongevalsdatum: ongevalsdatum || null,
        ongevalsomschrijving,
        arbeidsmiddelMerkType: merkType,
        arbeidsmiddelSerienummer: serienummer,
        omgevingscheck,
        werkgeverGeinformeerd: aanvulling.werkgeverGeinformeerd === true,
        ontmoetePersonen,
        andereOpmerkingen,
      },
    });
    if (resultaat.count === 0) throw new Error("Afstapping niet gevonden.");
    if (verwijderdeFotoIds.length > 0) {
      await transactie.afstappingFoto.deleteMany({
        where: { afstappingId, id: { in: verwijderdeFotoIds } },
      });
    }
    if (bijschriften.length > 0) {
      await Promise.all(bijschriften.map(({ id, omschrijving }) =>
        transactie.afstappingFoto.updateMany({
          where: { id, afstappingId, categorie: "DOSSIER" },
          data: { omschrijving },
        }),
      ));
    }
  });

  revalidatePath("/afstapping");
  revalidatePath("/afstapping/uitvoeren");
}
