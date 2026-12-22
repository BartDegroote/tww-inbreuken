import { notFound } from "next/navigation";

import { FOTO_ID_PATROON, leesFotoMarkeringen, leesFotoPijlen } from "@/lib/afstapping-fotos";
import { geldigeFotoRotatie } from "@/lib/foto-rotatie";
import { vereisGebruiker } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import FotodossierFormulier from "./FotodossierFormulier";

const datumInBelgie = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit",
});

export default async function FotodossierPagina({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [gebruiker, { id }] = await Promise.all([vereisGebruiker(), searchParams]);
  const vandaag = datumInBelgie.format(new Date());
  if (id === undefined) return <FotodossierFormulier key="nieuw" initieleBasis={{ adres: "", datum: vandaag, flow: "" }} initieleFotos={[]} />;
  if (typeof id !== "string" || !FOTO_ID_PATROON.test(id)) notFound();

  const dossier = await prisma.afstapping.findFirst({
    where: { id, gebruikerId: gebruiker.id, losFotodossier: true, verwijderdOp: null },
    select: {
      adres: true, afstappingsdatum: true, flow: true,
      fotos: {
        where: { categorie: "DOSSIER" },
        select: { id: true, categorie: true, omschrijving: true, markeringen: true, pijlen: true, rotatie: true },
        orderBy: [{ volgorde: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!dossier) notFound();
  return <FotodossierFormulier key={id} dossierId={id} initieleBasis={{ adres: dossier.adres, datum: dossier.afstappingsdatum, flow: dossier.flow }}
    initieleFotos={dossier.fotos.map((foto) => ({ ...foto, markeringen: leesFotoMarkeringen(foto.markeringen) ?? [], pijlen: leesFotoPijlen(foto.pijlen) ?? [], rotatie: geldigeFotoRotatie(foto.rotatie) ? foto.rotatie : 0 }))} />;
}
