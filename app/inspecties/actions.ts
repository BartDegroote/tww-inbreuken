"use server";

import { Prisma } from "@/app/generated/prisma/client";
import { revalidatePath } from "next/cache";

import {
  zoekEaoCode,
  type EaoCodeCategorie,
  type InbreukType,
} from "@/bibliotheek";
import { vereisGebruiker } from "@/lib/auth";
import { geldigeFotoPositie } from "@/lib/inspectie-fotos";
import {
  MAX_FOTOS_PER_INBREUK,
  MAX_FOTOS_PER_OPMERKING,
} from "@/lib/inspectie-limieten";
import { prisma } from "@/lib/prisma";

export type VaststellingInput = {
  id: string;
  tekst: string;
  geselecteerdeSpecifiekeElementIds: string[];
  eigenElementen: string[];
};

export type OpgeslagenInbreukInput = {
  id: string;
  standaardinbreukId: string;
  inbreukType: InbreukType;
  herinnering: boolean;
  beschrijving: string;
  beschrijvingOpmaak: Array<{
    tekst: string;
    vet?: boolean;
    donkergrijs?: boolean;
    lijstaccent?: boolean;
  }>;
  inCasu: string;
  toelichting: string;
  aanvulling: string;
  aanvullingOpmaak: Array<{
    tekst: string;
    vet?: boolean;
    donkergrijs?: boolean;
    lijstaccent?: boolean;
  }>;
  wettelijkeVerwijzing: string;
  specifiekeElementen: Array<{ id: string; tekst: string }>;
  geselecteerdeSpecifiekeElementIds: string[];
  specifiekeElementenAlsSituering: boolean;
  eigenElementenToegestaan: boolean;
  vaststellingen: VaststellingInput[];
  afwijkendeGebeurtenisCode: string;
  betrokkenVoorwerpCode: string;
  soortLetselCode: string;
  bewaardeFotoIds: string[];
  bewaardeFotoPosities?: number[];
};

export type OngevalsgegevensInput = {
  ernstigArbeidsongeval: boolean;
  slachtofferVoornaam: string;
  slachtofferNaam: string;
  ongevalsdatum: string;
  slachtofferWerkHervat: boolean | null;
  werkhervattingsdatum: string;
  werkpostBezocht: boolean | null;
  actieplanBeoordeeld: boolean;
};

function normaliseerOngevalsgegevens(
  gegevens: OngevalsgegevensInput,
  omschrijving: string,
): OngevalsgegevensInput {
  const genormaliseerd = {
    ernstigArbeidsongeval:
      gegevens.ernstigArbeidsongeval,
    slachtofferVoornaam:
      gegevens.slachtofferVoornaam.trim(),
    slachtofferNaam:
      gegevens.slachtofferNaam.trim(),
    ongevalsdatum: gegevens.ongevalsdatum.trim(),
    slachtofferWerkHervat:
      gegevens.slachtofferWerkHervat,
    werkhervattingsdatum:
      gegevens.werkhervattingsdatum.trim(),
    werkpostBezocht: gegevens.werkpostBezocht,
    actieplanBeoordeeld:
      gegevens.actieplanBeoordeeld !== false,
  };

  if (
    genormaliseerd.ernstigArbeidsongeval &&
    (!genormaliseerd.slachtofferVoornaam ||
      !genormaliseerd.slachtofferNaam ||
      !genormaliseerd.ongevalsdatum)
  ) {
    throw new Error(
      `Vul alle basisgegevens over ${omschrijving} in.`,
    );
  }

  if (
    genormaliseerd.ernstigArbeidsongeval &&
    (genormaliseerd.slachtofferVoornaam.length > 100 ||
      genormaliseerd.slachtofferNaam.length > 100 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(
        genormaliseerd.ongevalsdatum,
      ) ||
      (genormaliseerd.werkhervattingsdatum &&
        !/^\d{4}-\d{2}-\d{2}$/.test(
          genormaliseerd.werkhervattingsdatum,
        )))
  ) {
    throw new Error(
      `Controleer de naam en datum van ${omschrijving}.`,
    );
  }

  return genormaliseerd;
}

export type Aanspreking =
  | "HEER"
  | "MEVROUW"
  | "";

export type OntmoetePersoonInput = {
  aanspreking: Aanspreking;
  naam: string;
  functie: string;
};

export type AndereOpmerkingInput = {
  id: string;
  tekst: string;
  bewaardeFotoIds: string[];
  bewaardeFotoPosities?: number[];
};

function fotoPositieRijen(groep: { id: string; bewaardeFotoIds: string[]; bewaardeFotoPosities?: number[] }, maximum: number) {
  const posities = groep.bewaardeFotoPosities;
  if (posities === undefined) return [];
  if (!Array.isArray(posities) || posities.length !== groep.bewaardeFotoIds.length ||
    !posities.every((positie) => geldigeFotoPositie(positie, maximum)) || new Set(posities).size !== posities.length) {
    throw new Error("De fotovolgorde is ongeldig. Open de inspectie opnieuw.");
  }
  return groep.bewaardeFotoIds.map((id, index) => Prisma.sql`(${groep.id}::text, ${id}::text, ${posities[index]}::int)`);
}

function controleerEaoCode(
  categorie: EaoCodeCategorie,
  code: string,
  veldnaam: string,
): string {
  const opgeschoondeCode = code.trim();

  if (
    !opgeschoondeCode ||
    !zoekEaoCode(categorie, opgeschoondeCode)
  ) {
    throw new Error(
      `Kies een geldige code voor ${veldnaam}.`,
    );
  }

  return opgeschoondeCode;
}

function normaliseerOntmoetePersonen(
  personen: OntmoetePersoonInput[],
  vereisAanspreking = false,
): OntmoetePersoonInput[] {
  if (personen.length > 50) {
    throw new Error(
      "Je kunt maximaal 50 ontmoete personen toevoegen.",
    );
  }

  return personen
    .map((persoon) => {
      const aanspreking: Aanspreking =
        persoon.aanspreking === "HEER" ||
        persoon.aanspreking === "MEVROUW"
          ? persoon.aanspreking
          : "";

      return {
        aanspreking,
        naam: persoon.naam.trim(),
        functie: persoon.functie.trim(),
      };
    })
    .filter(
      (persoon) =>
        persoon.aanspreking.length > 0 ||
        persoon.naam.length > 0 ||
        persoon.functie.length > 0,
    )
    .map((persoon) => {
      if (
        !persoon.naam ||
        !persoon.functie ||
        (vereisAanspreking &&
          !persoon.aanspreking)
      ) {
        throw new Error(
          vereisAanspreking
            ? "Kies voor elke ontmoete persoon de aanspreking en vul de naam en functie in."
            : "Vul voor elke ontmoete persoon de naam en functie in.",
        );
      }

      if (
        persoon.naam.length > 150 ||
        persoon.functie.length > 150
      ) {
        throw new Error(
          "De naam en functie van een ontmoete persoon mogen maximaal 150 tekens bevatten.",
        );
      }

      return persoon;
    });
}

function normaliseerAndereOpmerkingen(
  opmerkingen: AndereOpmerkingInput[],
): AndereOpmerkingInput[] {
  if (opmerkingen.length > 50) {
    throw new Error(
      "Je kunt maximaal 50 andere opmerkingen toevoegen.",
    );
  }

  const ids = opmerkingen.map((opmerking) =>
    opmerking.id.trim(),
  );

  if (
    ids.some(
      (id) =>
        !id ||
        id.length > 100 ||
        !/^[a-zA-Z0-9_-]+$/.test(id),
    ) ||
    new Set(ids).size !== ids.length
  ) {
    throw new Error(
      "De andere opmerkingen bevatten een ongeldige identificatie.",
    );
  }

  return opmerkingen
    .map((opmerking) => ({
      id: opmerking.id.trim(),
      tekst: opmerking.tekst.trim(),
      bewaardeFotoIds: opmerking.bewaardeFotoIds,
      bewaardeFotoPosities: opmerking.bewaardeFotoPosities,
    }))
    .filter((opmerking) => Boolean(opmerking.tekst))
    .map((opmerking) => {
      if (opmerking.tekst.length > 2_000) {
        throw new Error(
          "Een andere opmerking mag maximaal 2.000 tekens bevatten.",
        );
      }

      if (
        opmerking.bewaardeFotoIds.length >
        MAX_FOTOS_PER_OPMERKING ||
        new Set(opmerking.bewaardeFotoIds).size !== opmerking.bewaardeFotoIds.length
      ) {
        throw new Error(
          `Je kunt maximaal ${MAX_FOTOS_PER_OPMERKING} foto’s aan één andere opmerking koppelen.`,
        );
      }

      return opmerking;
    });
}

function normaliseerVaststellingen(
  inbreuk: OpgeslagenInbreukInput,
): VaststellingInput[] {
  if (inbreuk.inbreukType === "EAO_CODES") {
    return [];
  }

  if (inbreuk.vaststellingen.length > 50) {
    throw new Error(
      "Je kunt maximaal 50 vaststellingen aan één inbreuk toevoegen.",
    );
  }

  const beschikbareElementIds = new Set(
    inbreuk.specifiekeElementen.map(
      (element) => element.id,
    ),
  );

  const vaststellingen =
    inbreuk.vaststellingen.map(
      (vaststelling, index) => {
        const tekst =
          vaststelling.tekst.trim();
        const geselecteerdeSpecifiekeElementIds =
          Array.from(
            new Set(
              vaststelling
                .geselecteerdeSpecifiekeElementIds,
            ),
          ).filter((id) =>
            beschikbareElementIds.has(id),
          );
        const eigenElementen = Array.from(
          new Map(
            vaststelling.eigenElementen
              .map((element) => element.trim())
              .filter(Boolean)
              .map((element) => [
                element.toLocaleLowerCase(
                  "nl-BE",
                ),
                element,
              ]),
          ).values(),
        );

        if (
          eigenElementen.length > 50 ||
          eigenElementen.some(
            (element) =>
              element.length > 1_000,
          )
        ) {
          throw new Error(
            `Controleer de vrije elementen bij vaststelling ${index + 1}.`,
          );
        }

        if (
          eigenElementen.length > 0 &&
          !inbreuk.eigenElementenToegestaan
        ) {
          throw new Error(
            "Vrije elementen zijn voor deze standaardinbreuk niet ingeschakeld.",
          );
        }

        if (
          !tekst &&
          geselecteerdeSpecifiekeElementIds.length ===
            0 &&
          eigenElementen.length === 0
        ) {
          return null;
        }

        if (tekst.length > 5_000) {
          throw new Error(
            `Vaststelling ${index + 1} mag maximaal 5.000 tekens bevatten.`,
          );
        }

        return {
          id:
            vaststelling.id.trim() ||
            `vaststelling-${index + 1}`,
          tekst,
          geselecteerdeSpecifiekeElementIds,
          eigenElementen,
        };
      },
    ).filter(
      (
        vaststelling,
      ): vaststelling is VaststellingInput =>
        vaststelling !== null,
    );

  return vaststellingen;
}

export async function maakInspectie(input: {
  onderneming: string;
  adres: string;
  inspectiedatum: string;
  inspecteur: string;
  flow: string;
}): Promise<string> {
  const gebruiker = await vereisGebruiker();
  const onderneming = input.onderneming.trim();
  const inspectiedatum = input.inspectiedatum.trim();
  const inspecteur = input.inspecteur.trim();
  const flow = input.flow.trim();

  if (!onderneming || !inspectiedatum || !inspecteur || !flow) {
    throw new Error("Vul alle verplichte inspectiegegevens in.");
  }

  const inspectie = await prisma.inspectie.create({
    data: {
      onderneming,
      adres: input.adres.trim(),
      inspectiedatum,
      inspecteur,
      flow,
      gebruikerId: gebruiker.id,
    },
    select: {
      id: true,
    },
  });

  revalidatePath("/inspecties");
  return inspectie.id;
}

export async function bewaarOntmoetePersonen(
  inspectieId: string,
  personen: OntmoetePersoonInput[],
): Promise<void> {
  const gebruiker = await vereisGebruiker();
  const ontmoetePersonen =
    normaliseerOntmoetePersonen(personen, true);
  const resultaat =
    await prisma.inspectie.updateMany({
      where: {
        id: inspectieId,
        gebruikerId: gebruiker.id,
        status: { not: "VERWIJDERD" },
      },
      data: { ontmoetePersonen },
    });

  if (resultaat.count === 0) {
    throw new Error("Inspectie niet gevonden.");
  }

  revalidatePath("/inspecties");
}

export async function bewaarInspectie(
  inspectieId: string,
  inbreuken: OpgeslagenInbreukInput[],
  vorigeBriefDatum: string,
  ongevalsgegevens: OngevalsgegevensInput,
  tweedeOngevalsgegevens: OngevalsgegevensInput,
  ontmoetePersonen: OntmoetePersoonInput[],
  andereOpmerkingen: AndereOpmerkingInput[],
) {
  const gebruiker = await vereisGebruiker();
  const inspectie = await prisma.inspectie.findFirst({
    where: { id: inspectieId, gebruikerId: gebruiker.id, status: { not: "VERWIJDERD" } },
    select: { id: true },
  });

  if (!inspectie) {
    throw new Error("Inspectie niet gevonden.");
  }

  const genormaliseerdeVorigeBriefDatum =
    vorigeBriefDatum.trim();

  if (
    genormaliseerdeVorigeBriefDatum &&
    !/^\d{4}-\d{2}-\d{2}$/.test(
      genormaliseerdeVorigeBriefDatum,
    )
  ) {
    throw new Error(
      "Controleer de datum van de vorige brief.",
    );
  }

  const eersteOngeval = normaliseerOngevalsgegevens(
    ongevalsgegevens,
    "het ernstig arbeidsongeval",
  );
  const tweedeOngeval = normaliseerOngevalsgegevens(
    tweedeOngevalsgegevens,
    "het tweede ernstig arbeidsongeval",
  );
  const genormaliseerdeOntmoetePersonen =
    normaliseerOntmoetePersonen(ontmoetePersonen);
  const genormaliseerdeAndereOpmerkingen =
    normaliseerAndereOpmerkingen(
      andereOpmerkingen,
    );
  const inbreukFotoPosities = inbreuken.flatMap((inbreuk) => fotoPositieRijen(inbreuk, MAX_FOTOS_PER_INBREUK));
  const opmerkingFotoPosities = genormaliseerdeAndereOpmerkingen.flatMap((opmerking) => fotoPositieRijen(opmerking, MAX_FOTOS_PER_OPMERKING));

  if (
    tweedeOngeval.ernstigArbeidsongeval &&
    !eersteOngeval.ernstigArbeidsongeval
  ) {
    throw new Error(
      "Voeg eerst het eerste ernstig arbeidsongeval toe.",
    );
  }

  await prisma.$transaction(async (transactie) => {
    const ids = inbreuken.map((inbreuk) => inbreuk.id);

    if (new Set(ids).size !== ids.length) {
      throw new Error("De inspectie bevat dubbele inbreuk-ID’s.");
    }

    if (ids.length > 0) {
      const vreemdeInbreuken = await transactie.inspectieInbreuk.count({
        where: {
          id: { in: ids },
          inspectieId: { not: inspectieId },
        },
      });

      if (vreemdeInbreuken > 0) {
        throw new Error("Een inbreuk behoort niet tot deze inspectie.");
      }
    }

    await transactie.inspectieInbreuk.deleteMany({
      where: {
        inspectieId,
        ...(ids.length > 0 ? { id: { notIn: ids } } : {}),
      },
    });

    for (const [volgorde, inbreuk] of inbreuken.entries()) {
      if (
        inbreuk.bewaardeFotoIds.length >
          MAX_FOTOS_PER_INBREUK ||
        new Set(inbreuk.bewaardeFotoIds).size !==
          inbreuk.bewaardeFotoIds.length
      ) {
        throw new Error(
          `Je kunt maximaal ${MAX_FOTOS_PER_INBREUK} foto’s aan één inbreuk koppelen.`,
        );
      }

      const inbreukType: InbreukType =
        inbreuk.inbreukType === "EAO_CODES"
          ? "EAO_CODES"
          : "STANDAARD";
      const afwijkendeGebeurtenisCode =
        inbreukType === "EAO_CODES"
          ? controleerEaoCode(
              "afwijkendeGebeurtenissen",
              inbreuk.afwijkendeGebeurtenisCode,
              "afwijkende gebeurtenis",
            )
          : null;
      const betrokkenVoorwerpCode =
        inbreukType === "EAO_CODES"
          ? controleerEaoCode(
              "betrokkenVoorwerpen",
              inbreuk.betrokkenVoorwerpCode,
              "betrokken voorwerp",
            )
          : null;
      const soortLetselCode =
        inbreukType === "EAO_CODES"
          ? controleerEaoCode(
              "soortenLetsel",
              inbreuk.soortLetselCode,
              "soort letsel",
            )
          : null;
      const vaststellingen =
        normaliseerVaststellingen(inbreuk);
      const eersteVaststelling =
        vaststellingen[0];

      if (
        inbreukType === "EAO_CODES" &&
        !eersteOngeval.ernstigArbeidsongeval
      ) {
        throw new Error(
          "Schakel Ernstig arbeidsongeval in om een EAO-code-inbreuk te gebruiken.",
        );
      }

      const data = {
        standaardinbreukId: inbreuk.standaardinbreukId || null,
        inbreukType,
        herinnering: inbreuk.herinnering === true,
        volgorde,
        beschrijving: inbreuk.beschrijving,
        beschrijvingOpmaak: inbreuk.beschrijvingOpmaak,
        inCasu:
          eersteVaststelling?.tekst ?? "",
        toelichting: inbreuk.toelichting,
        aanvulling: inbreuk.aanvulling,
        aanvullingOpmaak: inbreuk.aanvullingOpmaak,
        wettelijkeVerwijzing: inbreuk.wettelijkeVerwijzing,
        specifiekeElementen: inbreuk.specifiekeElementen,
        geselecteerdeSpecifiekeElementIds:
          eersteVaststelling
            ?.geselecteerdeSpecifiekeElementIds ??
          [],
        specifiekeElementenAlsSituering:
          inbreuk.specifiekeElementenAlsSituering,
        eigenElementenToegestaan:
          inbreuk.eigenElementenToegestaan,
        vaststellingen:
          vaststellingen as Prisma.InputJsonValue,
        afwijkendeGebeurtenisCode,
        betrokkenVoorwerpCode,
        soortLetselCode,
      };

      await transactie.inspectieInbreuk.upsert({
        where: { id: inbreuk.id },
        create: { id: inbreuk.id, inspectieId, ...data },
        update: data,
      });
    }

    if (inbreuken.length > 0) {
      await transactie.inspectieFoto.deleteMany({
        where: {
          OR: inbreuken.map((inbreuk) => ({
            inspectieInbreukId: inbreuk.id,
            ...(inbreuk.bewaardeFotoIds.length > 0
              ? {
                  id: {
                    notIn: inbreuk.bewaardeFotoIds,
                  },
                }
              : {}),
          })),
        },
      });
    }

    if (inbreukFotoPosities.length) {
      await transactie.$executeRaw`
        UPDATE "InspectieFoto" AS foto
        SET "volgorde" = positie.nr
        FROM (VALUES ${Prisma.join(inbreukFotoPosities)}) AS positie(groep, id, nr), "InspectieInbreuk" AS inbreuk
        WHERE foto.id = positie.id AND foto."inspectieInbreukId" = positie.groep
          AND inbreuk.id = positie.groep AND inbreuk."inspectieId" = ${inspectieId}
          AND foto."volgorde" IS DISTINCT FROM positie.nr
      `;
    }

    await transactie.inspectie.update({
      where: { id: inspectieId },
      data: {
        vorigeBriefDatum:
          genormaliseerdeVorigeBriefDatum || null,
        ontmoetePersonen:
          genormaliseerdeOntmoetePersonen,
        andereOpmerkingen:
          genormaliseerdeAndereOpmerkingen.map(
            ({ id, tekst }) => ({ id, tekst }),
          ),
        ernstigArbeidsongeval:
          eersteOngeval.ernstigArbeidsongeval,
        slachtofferVoornaam:
          eersteOngeval.ernstigArbeidsongeval
            ? eersteOngeval.slachtofferVoornaam
            : null,
        slachtofferNaam:
          eersteOngeval.ernstigArbeidsongeval
            ? eersteOngeval.slachtofferNaam
            : null,
        ongevalsdatum:
          eersteOngeval.ernstigArbeidsongeval
            ? eersteOngeval.ongevalsdatum
            : null,
        slachtofferWerkHervat:
          eersteOngeval.ernstigArbeidsongeval
            ? eersteOngeval.slachtofferWerkHervat
            : null,
        werkhervattingsdatum:
          eersteOngeval.ernstigArbeidsongeval &&
          eersteOngeval.slachtofferWerkHervat === true &&
          eersteOngeval.werkhervattingsdatum
            ? eersteOngeval.werkhervattingsdatum
            : null,
        werkpostBezocht:
          eersteOngeval.ernstigArbeidsongeval
            ? eersteOngeval.werkpostBezocht
            : null,
        actieplanBeoordeeld:
          eersteOngeval.ernstigArbeidsongeval
            ? eersteOngeval.actieplanBeoordeeld
            : true,
        tweedeArbeidsongeval:
          tweedeOngeval.ernstigArbeidsongeval
            ? ({
                ...tweedeOngeval,
                werkhervattingsdatum:
                  tweedeOngeval.slachtofferWerkHervat === true
                    ? tweedeOngeval.werkhervattingsdatum
                    : "",
              } satisfies Prisma.InputJsonObject)
            : ({} satisfies Prisma.InputJsonObject),
        gewijzigdOp: new Date(),
      },
    });

    const opmerkingIds =
      genormaliseerdeAndereOpmerkingen.map(
        (opmerking) => opmerking.id,
      );

    if (opmerkingFotoPosities.length) {
      await transactie.$executeRaw`
        UPDATE "AndereOpmerkingFoto" AS foto
        SET "volgorde" = positie.nr
        FROM (VALUES ${Prisma.join(opmerkingFotoPosities)}) AS positie(groep, id, nr)
        WHERE foto.id = positie.id AND foto."opmerkingId" = positie.groep AND foto."inspectieId" = ${inspectieId}
          AND foto."volgorde" IS DISTINCT FROM positie.nr
      `;
    }

    if (opmerkingIds.length === 0) {
      await transactie.andereOpmerkingFoto.deleteMany({
        where: { inspectieId },
      });
    } else {
      await transactie.andereOpmerkingFoto.deleteMany({
        where: {
          inspectieId,
          OR: [
            {
              opmerkingId: {
                notIn: opmerkingIds,
              },
            },
            ...genormaliseerdeAndereOpmerkingen.map(
              (opmerking) => ({
                opmerkingId: opmerking.id,
                ...(opmerking.bewaardeFotoIds.length > 0
                  ? {
                      id: {
                        notIn:
                          opmerking.bewaardeFotoIds,
                      },
                    }
                  : {}),
              }),
            ),
          ],
        },
      });
    }
  }, { timeout: 60_000 });

  revalidatePath("/inspecties");
  return { opgeslagenOp: new Date().toISOString() };
}

export async function verplaatsNaarPrullenmand(inspectieId: string) {
  const gebruiker = await vereisGebruiker();
  await prisma.inspectie.updateMany({
    where: { id: inspectieId, gebruikerId: gebruiker.id },
    data: { status: "VERWIJDERD", verwijderdOp: new Date() },
  });
  revalidatePath("/inspecties");
}

export async function herstelInspectie(inspectieId: string) {
  const gebruiker = await vereisGebruiker();
  await prisma.inspectie.updateMany({
    where: { id: inspectieId, gebruikerId: gebruiker.id },
    data: { status: "CONCEPT", verwijderdOp: null },
  });
  revalidatePath("/inspecties");
}

export async function verwijderInspectieDefinitief(inspectieId: string) {
  const gebruiker = await vereisGebruiker();
  await prisma.inspectie.deleteMany({
    where: {
      id: inspectieId,
      gebruikerId: gebruiker.id,
      status: "VERWIJDERD",
    },
  });
  revalidatePath("/inspecties");
}
