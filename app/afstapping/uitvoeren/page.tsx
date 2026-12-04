import { notFound } from "next/navigation";

import AppBalk from "@/app/componenten/AppBalk";
import type { Aanspreking } from "@/app/afstapping/actions";
import { leesOmgevingscheck } from "@/lib/afstapping-omgeving";
import { vereisGebruiker } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import AfstappingClient from "./AfstappingClient";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ id?: string }> };

type PersoonJson = { aanspreking?: unknown; naam?: unknown; functie?: unknown };
type OpmerkingJson = { tekst?: unknown };

export default async function AfstappingUitvoerenPagina({ searchParams }: Props) {
  const gebruiker = await vereisGebruiker();
  const id = (await searchParams).id;
  if (!id) notFound();

  const afstapping = await prisma.afstapping.findFirst({
    where: { id, gebruikerId: gebruiker.id },
    include: {
      fotos: {
        select: { id: true, categorie: true, omschrijving: true },
        orderBy: { volgorde: "asc" },
      },
    },
  });
  if (!afstapping) notFound();

  const personen = Array.isArray(afstapping.ontmoetePersonen)
    ? (afstapping.ontmoetePersonen as PersoonJson[]).map((persoon, index) => ({
        id: `persoon-${index + 1}`,
        aanspreking:
          persoon.aanspreking === "HEER" || persoon.aanspreking === "MEVROUW"
            ? (persoon.aanspreking as Aanspreking)
            : "",
        naam: typeof persoon.naam === "string" ? persoon.naam : "",
        functie: typeof persoon.functie === "string" ? persoon.functie : "",
      }))
    : [];
  const opmerkingen = Array.isArray(afstapping.andereOpmerkingen)
    ? (afstapping.andereOpmerkingen as OpmerkingJson[]).map((opmerking, index) => ({
        id: `opmerking-${index + 1}`,
        tekst: typeof opmerking.tekst === "string" ? opmerking.tekst : "",
      }))
    : [];

  return (
    <main className="tww-canvas min-h-screen">
      <div className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-8">
        <AppBalk />
        <AfstappingClient
          key={afstapping.id}
          afstapping={{
            id: afstapping.id,
            onderneming: afstapping.onderneming,
            adres: afstapping.adres,
            datum: afstapping.afstappingsdatum,
            flow: afstapping.flow,
          }}
          initielePersonen={personen}
          initieleOpmerkingen={opmerkingen}
          initieleAanvulling={{
            ongevalsomschrijving: afstapping.ongevalsomschrijving,
            merkType: afstapping.arbeidsmiddelMerkType,
            serienummer: afstapping.arbeidsmiddelSerienummer,
            omgevingscheck: leesOmgevingscheck(afstapping.omgevingscheck),
            werkgeverGeinformeerd: afstapping.werkgeverGeinformeerd,
          }}
          initieleFotos={afstapping.fotos}
          initieelSlachtoffer={{
            voornaam: afstapping.slachtofferVoornaam ?? "",
            naam: afstapping.slachtofferNaam ?? "",
            ongevalsdatum: afstapping.ongevalsdatum ?? "",
          }}
        />
      </div>
    </main>
  );
}
