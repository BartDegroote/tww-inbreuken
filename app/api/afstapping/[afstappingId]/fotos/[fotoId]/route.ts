import {
  ARBEIDSMIDDEL_FOTOS,
  FOTO_ID_PATROON,
  herkenFotoType,
  leesFotoMarkeringen,
  leesFotoPijlen,
  MAX_DOSSIERFOTOS,
  MAX_FOTO_BYTES,
  MAX_FOTO_OMSCHRIJVING,
  type FotoPijl,
} from "@/lib/afstapping-fotos";
import { huidigeGebruiker } from "@/lib/auth";
import { geldigeFotoRotatie } from "@/lib/foto-rotatie";
import { prisma } from "@/lib/prisma";

type Props = { params: Promise<{ afstappingId: string; fotoId: string }> };
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

function fout(melding: string, status: number) {
  return Response.json({ fout: melding }, { status, headers: PRIVATE_HEADERS });
}

export async function GET(_request: Request, { params }: Props) {
  const gebruiker = await huidigeGebruiker();
  if (!gebruiker) return fout("Niet aangemeld.", 401);

  const { afstappingId, fotoId } = await params;
  const foto = await prisma.afstappingFoto.findFirst({
    where: { id: fotoId, afstappingId, afstapping: { gebruikerId: gebruiker.id, verwijderdOp: null } },
    select: { data: true, mimeType: true },
  });
  if (!foto) return fout("Foto niet gevonden.", 404);

  return new Response(foto.data, {
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": foto.mimeType,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: Request, { params }: Props) {
  const oorsprong = request.headers.get("origin");
  const url = new URL(request.url);
  const host = request.headers.get("host");
  if (oorsprong && oorsprong !== url.origin && oorsprong !== `${url.protocol}//${host}`) {
    return fout("Ongeldige aanvraagbron.", 403);
  }

  const gebruiker = await huidigeGebruiker();
  if (!gebruiker) return fout("Niet aangemeld.", 401);

  const { afstappingId, fotoId } = await params;
  if (!FOTO_ID_PATROON.test(fotoId)) return fout("Ongeldige foto.", 400);
  if (Number(request.headers.get("content-length")) > MAX_FOTO_BYTES + 32_000) {
    return fout("De foto is te groot om op te slaan.", 413);
  }

  const formulier = await request.formData().catch(() => null);
  const bestand = formulier?.get("foto");
  const categorie = formulier?.get("categorie");
  if (categorie !== "DOSSIER" && categorie !== "ARBEIDSMIDDEL" && categorie !== "IDENTIFICATIEPLAATJE") {
    return fout("Ongeldige fotocategorie.", 400);
  }
  const tekst = formulier?.get("omschrijving");
  const markeringenTekst = formulier?.get("markeringen");
  const markeringen = (() => {
    if (markeringenTekst == null) return [];
    if (typeof markeringenTekst !== "string" || markeringenTekst.length > 2000) return null;
    try { return leesFotoMarkeringen(JSON.parse(markeringenTekst)); } catch { return null; }
  })();
  if (!markeringen) return fout("Ongeldige fotomarkeringen.", 400);
  const pijlenTekst = formulier?.get("pijlen");
  const rotatieFormulier = formulier?.get("rotatie");
  const rotatie = typeof rotatieFormulier === "string" && /^[0-3]$/.test(rotatieFormulier) ? Number(rotatieFormulier) : undefined;
  if (rotatieFormulier != null && !geldigeFotoRotatie(rotatie)) return fout("Ongeldige foto-oriëntatie.", 400);
  let pijlen: FotoPijl[] | undefined;
  if (pijlenTekst != null) {
    if (typeof pijlenTekst !== "string" || pijlenTekst.length > 10_000) return fout("Ongeldige fotopijlen.", 400);
    try {
      const waarde = leesFotoPijlen(JSON.parse(pijlenTekst));
      if (!waarde) return fout("Ongeldige fotopijlen.", 400);
      pijlen = waarde;
    } catch { return fout("Ongeldige fotopijlen.", 400); }
  }
  const omschrijving = categorie === "DOSSIER"
    ? (typeof tekst === "string" ? tekst.trim() : "")
    : ARBEIDSMIDDEL_FOTOS[categorie];
  if (omschrijving.length > MAX_FOTO_OMSCHRIJVING) {
    return fout("Vul een geldig bijschrift in voor deze foto.", 400);
  }
  if (!(bestand instanceof File) || bestand.size === 0) return fout("Ongeldig fotobestand.", 400);
  if (bestand.size > MAX_FOTO_BYTES) return fout("De foto is te groot om op te slaan.", 413);

  const data = new Uint8Array(await bestand.arrayBuffer());
  const mimeType = herkenFotoType(data);
  if (!mimeType) return fout("Gebruik een JPG-, PNG- of WebP-foto.", 415);

  try {
    const resultaat = await prisma.$transaction(async (transactie) => {
      // Serialiseer uploads per dossier, ook als het dossier in twee tabbladen openstaat.
      const eigenaar = await transactie.afstapping.updateMany({
        where: {
          id: afstappingId, gebruikerId: gebruiker.id, verwijderdOp: null,
          ...(categorie !== "DOSSIER" ? { losFotodossier: false } : !omschrijving ? { losFotodossier: true } : {}),
        },
        data: { gewijzigdOp: new Date() },
      });
      if (eigenaar.count === 0) return "niet-gevonden";

      const bestaand = await transactie.afstappingFoto.findUnique({
        where: { id: fotoId },
        select: { afstappingId: true, categorie: true },
      });
      // Na een onderbroken antwoord kan dezelfde upload veilig nog eens worden ingediend.
      if (bestaand) {
        if (bestaand.afstappingId !== afstappingId || bestaand.categorie !== categorie) return "conflict";
        await transactie.afstappingFoto.update({ where: { id: fotoId }, data: { omschrijving, markeringen, ...(pijlen !== undefined && { pijlen }), ...(rotatie !== undefined && { rotatie }) } });
        return "bewaard";
      }

      const aantal = await transactie.afstappingFoto.count({ where: { afstappingId, categorie } });
      if (aantal >= (categorie === "DOSSIER" ? MAX_DOSSIERFOTOS : 1)) return "vol";

      await transactie.afstappingFoto.create({
        data: { id: fotoId, afstappingId, categorie, omschrijving, markeringen, pijlen: pijlen ?? [], rotatie: rotatie ?? 0, mimeType, data },
        select: { id: true },
      });
      return "bewaard";
    });

    if (resultaat === "niet-gevonden") return fout(omschrijving ? "Afstapping niet gevonden." : "Dossier niet beschikbaar of vul eerst een bijschrift in.", 404);
    if (resultaat === "conflict") return fout("Deze foto-ID is al in gebruik.", 409);
    if (resultaat === "vol") {
      return fout(categorie === "DOSSIER" ? `Maximum ${MAX_DOSSIERFOTOS} dossierfoto’s bereikt.` : "Dit fotovak is al ingevuld.", 409);
    }
    return Response.json({ id: fotoId }, { headers: PRIVATE_HEADERS });
  } catch {
    console.error("[afstapping] Foto opslaan mislukt.");
    return fout("Deze foto kon niet worden opgeslagen. Probeer opnieuw.", 500);
  }
}
