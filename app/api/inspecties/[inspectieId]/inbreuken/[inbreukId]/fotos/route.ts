import { NextResponse } from "next/server";

import { huidigeGebruiker } from "@/lib/auth";
import { leesInspectieFotoUpload } from "@/lib/inspectie-fotos";
import { MAX_FOTOS_PER_INBREUK } from "@/lib/inspectie-limieten";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ inspectieId: string; inbreukId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const oorsprong = request.headers.get("origin");
  if (oorsprong && oorsprong !== new URL(request.url).origin) {
    return NextResponse.json({ fout: "Ongeldige aanvraagbron." }, { status: 403 });
  }

  const gebruiker = await huidigeGebruiker();

  if (!gebruiker) {
    return NextResponse.json({ fout: "Niet aangemeld." }, { status: 401 });
  }

  const { inspectieId, inbreukId } = await context.params;
  const inbreuk = await prisma.inspectieInbreuk.findFirst({
    where: {
      id: inbreukId,
      inspectieId,
      inspectie: { gebruikerId: gebruiker.id, status: { not: "VERWIJDERD" } },
    },
    select: {
      id: true,
      _count: {
        select: { fotos: true },
      },
    },
  });

  if (!inbreuk) {
    return NextResponse.json({ fout: "Inbreuk niet gevonden." }, { status: 404 });
  }

  const formData = await request.formData();
  const upload = leesInspectieFotoUpload(formData, MAX_FOTOS_PER_INBREUK);
  if (!upload) return NextResponse.json({ fout: "Ongeldige foto of fotovolgorde." }, { status: 400 });
  if (!upload.fotoId && inbreuk._count.fotos >= MAX_FOTOS_PER_INBREUK) {
    return NextResponse.json(
      {
        fout: `Je kunt maximaal ${MAX_FOTOS_PER_INBREUK} foto’s aan één inbreuk koppelen.`,
      },
      { status: 409 },
    );
  }

  const bestand = formData.get("foto");

  if (!(bestand instanceof File) || !bestand.type.startsWith("image/")) {
    return NextResponse.json({ fout: "Ongeldig fotobestand." }, { status: 400 });
  }

  if (bestand.size > 3_000_000) {
    return NextResponse.json(
      { fout: "De verwerkte foto is groter dan 3 MB." },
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
    const resultaat = await prisma.inspectieFoto.updateMany({
      where: {
        id: upload.fotoId, inspectieInbreukId: inbreukId,
        inspectieInbreuk: { inspectieId, inspectie: { gebruikerId: gebruiker.id, status: { not: "VERWIJDERD" } } },
      },
      data,
    });
    if (!resultaat.count) return NextResponse.json({ fout: "Foto niet gevonden." }, { status: 404 });
    return NextResponse.json({ id: upload.fotoId, naam: data.naam, url: `/api/fotos/${upload.fotoId}` });
  }
  const foto = await prisma.inspectieFoto.create({
    data: { ...data, inspectieInbreukId: inbreukId },
    select: { id: true, naam: true },
  });

  return NextResponse.json({
    ...foto,
    url: `/api/fotos/${foto.id}`,
  });
}
