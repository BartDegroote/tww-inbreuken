import { notFound } from "next/navigation";

import AppBalk from "@/app/componenten/AppBalk";
import { arbeidsauditoraatNaamopties, isArbeidsauditoraatAfdeling } from "@/lib/afstapping-arbeidsauditoraat";
import { leesAfstappingDocumenten } from "@/lib/afstapping-documenten";
import { leesFotoMarkeringen, leesFotoPijlen } from "@/lib/afstapping-fotos";
import { geldigeFotoRotatie } from "@/lib/foto-rotatie";
import { leesOmgevingscheck } from "@/lib/afstapping-omgeving";
import { leesAfstappingOndernemingen } from "@/lib/afstapping-ondernemingen";
import { leesAfstappingPersonen } from "@/lib/afstapping-personen";
import { rrnOpslagBeschikbaar } from "@/lib/afstapping-rrn-beveiliging";
import { vereisGebruiker } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import AfstappingClient from "./AfstappingClient";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ id?: string }> };

type OpmerkingJson = { tekst?: unknown };

export default async function AfstappingUitvoerenPagina({ searchParams }: Props) {
  const gebruiker = await vereisGebruiker();
  const id = (await searchParams).id;
  if (!id) notFound();

  const [afstapping, auditoraatPersonen] = await Promise.all([
    prisma.afstapping.findFirst({
      where: { id, gebruikerId: gebruiker.id, verwijderdOp: null, losFotodossier: false },
      include: {
        fotos: {
          select: { id: true, categorie: true, omschrijving: true, markeringen: true, pijlen: true, rotatie: true },
          orderBy: { volgorde: "asc" },
        },
      },
    }),
    prisma.afstapping.groupBy({
      by: ["arbeidsauditoraatNaam"],
      where: { gebruikerId: gebruiker.id, verwijderdOp: null, losFotodossier: false, arbeidsauditoraatNaam: { not: null } },
      orderBy: [{ _max: { gewijzigdOp: "desc" } }, { arbeidsauditoraatNaam: "asc" }],
      take: 100,
    }),
  ]);
  if (!afstapping) notFound();

  const personen = leesAfstappingPersonen(afstapping.ontmoetePersonen);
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
          auditoraatNaamopties={arbeidsauditoraatNaamopties(auditoraatPersonen.map(({ arbeidsauditoraatNaam }) => arbeidsauditoraatNaam))}
          initieleAanvulling={{
            ongevalsomschrijving: afstapping.ongevalsomschrijving,
            merkType: afstapping.arbeidsmiddelMerkType,
            serienummer: afstapping.arbeidsmiddelSerienummer,
            omgevingscheck: leesOmgevingscheck(afstapping.omgevingscheck),
            werkgeverGeinformeerd: afstapping.werkgeverGeinformeerd,
            ondernemingen: leesAfstappingOndernemingen(afstapping.betrokkenOndernemingen),
            ontvangenDocumenten: leesAfstappingDocumenten(afstapping.ontvangenDocumenten),
            arbeidsauditoraat: {
              afdeling: isArbeidsauditoraatAfdeling(afstapping.arbeidsauditoraatAfdeling) ? afstapping.arbeidsauditoraatAfdeling : "",
              naam: afstapping.arbeidsauditoraatNaam ?? "",
            },
          }}
          initieleFotos={afstapping.fotos.map((foto) => ({ ...foto, markeringen: leesFotoMarkeringen(foto.markeringen) ?? [], pijlen: leesFotoPijlen(foto.pijlen) ?? [], rotatie: geldigeFotoRotatie(foto.rotatie) ? foto.rotatie : 0 }))}
          heeftSlachtofferRrn={Boolean(afstapping.slachtofferRrnVersleuteld)}
          rrnOpslagIngeschakeld={rrnOpslagBeschikbaar()}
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
