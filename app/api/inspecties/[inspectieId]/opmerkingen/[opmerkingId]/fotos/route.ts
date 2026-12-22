import { NextResponse } from "next/server";

import { huidigeGebruiker } from "@/lib/auth";
import { leesInspectieFotoUpload } from "@/lib/inspectie-fotos";
import { MAX_FOTOS_PER_OPMERKING } from "@/lib/inspectie-limieten";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{
    inspectieId: string;
    opmerkingId: string;
  }>;
};

function bevatOpmerking(
  waarde: unknown,
  opmerkingId: string,
): boolean {
  return (
    Array.isArray(waarde) &&
    waarde.some(
      (opmerking) =>
        typeof opmerking === "object" &&
        opmerking !== null &&
        !Array.isArray(opmerking) &&
        (opmerking as { id?: unknown }).id ===
          opmerkingId,
    )
  );
}

export async function POST(
  request: Request,
  context: RouteContext,
) {
  const oorsprong = request.headers.get("origin");
  if (
    oorsprong &&
    oorsprong !== new URL(request.url).origin
  ) {
    return NextResponse.json(
      { fout: "Ongeldige aanvraagbron." },
      { status: 403 },
    );
  }

  const gebruiker = await huidigeGebruiker();

  if (!gebruiker) {
    return NextResponse.json(
      { fout: "Niet aangemeld." },
      { status: 401 },
    );
  }

  const { inspectieId, opmerkingId } =
    await context.params;
  const inspectie = await prisma.inspectie.findFirst({
    where: {
      id: inspectieId,
      gebruikerId: gebruiker.id,
      status: { not: "VERWIJDERD" },
    },
    select: {
      id: true,
      andereOpmerkingen: true,
      _count: {
        select: {
          andereOpmerkingFotos: {
            where: { opmerkingId },
          },
        },
      },
    },
  });

  if (
    !inspectie ||
    !bevatOpmerking(
      inspectie.andereOpmerkingen,
      opmerkingId,
    )
  ) {
    return NextResponse.json(
      { fout: "Opmerking niet gevonden." },
      { status: 404 },
    );
  }

  const formData = await request.formData();
  const upload = leesInspectieFotoUpload(formData, MAX_FOTOS_PER_OPMERKING);
  if (!upload) return NextResponse.json({ fout: "Ongeldige foto of fotovolgorde." }, { status: 400 });
  if (!upload.fotoId && inspectie._count.andereOpmerkingFotos >= MAX_FOTOS_PER_OPMERKING) {
    return NextResponse.json(
      {
        fout: `Je kunt maximaal ${MAX_FOTOS_PER_OPMERKING} foto’s aan één andere opmerking koppelen.`,
      },
      { status: 409 },
    );
  }

  const bestand = formData.get("foto");

  if (
    !(bestand instanceof File) ||
    !bestand.type.startsWith("image/")
  ) {
    return NextResponse.json(
      { fout: "Ongeldig fotobestand." },
      { status: 400 },
    );
  }

  if (bestand.size > 3_000_000) {
    return NextResponse.json(
      {
        fout: "De verwerkte foto is groter dan 3 MB.",
      },
      { status: 413 },
    );
  }

  const data = {
    naam: bestand.name.slice(0, 240),
    mimeType: bestand.type,
    data: new Uint8Array(await bestand.arrayBuffer()),
    ...(upload.volgorde !== undefined && { volgorde: upload.volgorde }),
  };
  if (upload.fotoId) {
    const resultaat = await prisma.andereOpmerkingFoto.updateMany({
      where: {
        id: upload.fotoId, inspectieId, opmerkingId,
        inspectie: { gebruikerId: gebruiker.id, status: { not: "VERWIJDERD" } },
      },
      data,
    });
    if (!resultaat.count) return NextResponse.json({ fout: "Foto niet gevonden." }, { status: 404 });
    return NextResponse.json({ id: upload.fotoId, naam: data.naam, url: `/api/opmerking-fotos/${upload.fotoId}` });
  }
  const foto = await prisma.andereOpmerkingFoto.create({
    data: { ...data, inspectieId, opmerkingId },
    select: { id: true, naam: true },
  });

  return NextResponse.json({
    ...foto,
    url: `/api/opmerking-fotos/${foto.id}`,
  });
}
