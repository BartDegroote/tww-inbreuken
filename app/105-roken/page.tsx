import { vereisGebruiker } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isRokenConceptId } from "@/lib/roken-concept";
import { leesRokenConcept } from "@/lib/roken-concept-opslag";

import Roken105Formulier from "./Roken105Formulier";

export const dynamic = "force-dynamic";
const jaarInBelgie = new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", year: "numeric" });

export default async function Roken105Pagina({ searchParams }: { searchParams: Promise<{ concept?: string | string[] }> }) {
  const [gebruiker, { concept }] = await Promise.all([vereisGebruiker(), searchParams]);
  const resultaat = isRokenConceptId(concept)
    ? await leesRokenConcept(prisma, gebruiker.id, concept).then((geopend) => ({ geopend, opslagFout: false }))
      .catch(() => ({ geopend: null, opslagFout: true }))
    : { geopend: null, opslagFout: false };
  const fout = resultaat.opslagFout ? "Het 105-concept kon niet worden geladen. Probeer opnieuw."
    : concept !== undefined && !resultaat.geopend ? "Dit 105-concept is niet meer beschikbaar." : "";

  return (
    <Roken105Formulier
      key={resultaat.geopend?.id ?? "nieuw"}
      jaar={jaarInBelgie.format(new Date())}
      naamInspecteur={gebruiker.naam}
      initieelConcept={resultaat.geopend}
      conceptenFout={fout}
    />
  );
}
