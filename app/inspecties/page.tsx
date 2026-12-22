import Link from "next/link";

import AfstappingPrullenmandActies from "@/app/afstapping/AfstappingPrullenmandActies";
import AppBalk from "@/app/componenten/AppBalk";
import { vereisGebruiker } from "@/lib/auth";
import { maakDossierOverzicht } from "@/lib/openstaande-dossiers";
import { prisma } from "@/lib/prisma";
import { ruimVervallenPrullenmandOp } from "@/lib/retentie";
import { lijstRokenConcepten } from "@/lib/roken-concept-opslag";

import InspectieActies from "./InspectieActies";
import RokenConceptActies from "./RokenConceptActies";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ prullenmand?: string; afgerond?: string }> };
const typeKleur = {
  Inspectie: "bg-blue-50 text-blue-800",
  Afstapping: "bg-teal-50 text-teal-800",
  Fotodossier: "bg-indigo-50 text-indigo-800",
  "105 - roken": "bg-amber-50 text-amber-900",
};

export default async function InspectiesPagina({ searchParams }: Props) {
  const [gebruiker, filters] = await Promise.all([vereisGebruiker(), searchParams]);
  const toonPrullenmand = filters.prullenmand === "1";
  const toonAfgerond = !toonPrullenmand && filters.afgerond === "1";
  const toonOpenstaand = !toonPrullenmand && !toonAfgerond;
  const inspectiesOphalen = ruimVervallenPrullenmandOp(gebruiker.id).then(() => prisma.inspectie.findMany({
    where: {
      gebruikerId: gebruiker.id,
      status: toonPrullenmand ? "VERWIJDERD" : toonAfgerond ? "AFGEROND" : "CONCEPT",
    },
    select: {
      id: true,
      flow: true,
      onderneming: true,
      inspectiedatum: true,
      gewijzigdOp: true,
      _count: { select: { inbreuken: true } },
    },
    orderBy: { gewijzigdOp: "desc" },
  }));
  const [inspecties, afstappingen, roken] = await Promise.all([
    inspectiesOphalen,
    toonOpenstaand || toonPrullenmand ? prisma.afstapping.findMany({
      where: { gebruikerId: gebruiker.id, verwijderdOp: toonPrullenmand ? { not: null } : null },
      select: {
        id: true, flow: true, onderneming: true, adres: true, afstappingsdatum: true, gewijzigdOp: true, losFotodossier: true, verwijderdOp: true,
        _count: { select: { fotos: { where: { categorie: "DOSSIER" } } } },
      },
    }) : [],
    toonOpenstaand ? lijstRokenConcepten(prisma, gebruiker.id).then((concepten) => ({ concepten, fout: false }))
      .catch(() => ({ concepten: [], fout: true })) : { concepten: [], fout: false },
  ]);
  const dossiers = maakDossierOverzicht(inspecties, afstappingen, roken.concepten);

  return (
    <main className="tww-canvas min-h-screen">
      <div className="mx-auto max-w-5xl px-5 pb-8 pt-6 sm:px-8">
        <AppBalk />

        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="mt-8 text-3xl font-extrabold tracking-tight text-slate-950">
              {toonPrullenmand ? "Prullenmand" : toonAfgerond ? "Afgeronde inspecties" : "Openstaande dossiers"}
            </h1>
            {toonOpenstaand && <p className="mt-2 text-sm text-slate-600">Inspecties, afstappingen, fotodossiers en 105-concepten samen, recent gewijzigd bovenaan.</p>}
          </div>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Link
              href={toonOpenstaand ? "/inspecties?prullenmand=1" : "/inspecties"}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {toonOpenstaand ? "Prullenmand" : "Openstaande dossiers"}
            </Link>
            {toonOpenstaand && (
              <Link href="/inspecties?afgerond=1" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Afgeronde inspecties
              </Link>
            )}
            {toonOpenstaand && (
              <Link href="/inspecties/nieuw" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
                Nieuwe inspectie
              </Link>
            )}
          </div>
        </div>

        {roken.fout && <p role="status" className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">De 105-concepten konden niet worden geladen. De andere dossiers blijven beschikbaar.</p>}

        {dossiers.length === 0 ? (
          <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm">
            {toonPrullenmand ? "De prullenmand is leeg." : toonAfgerond ? "Er zijn geen afgeronde inspecties." : "Er zijn geen openstaande dossiers om te tonen."}
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {dossiers.map((dossier) => (
              <article key={`${dossier.type}-${dossier.id}`} className="rounded-2xl border border-white bg-white/95 p-5 shadow-[0_10px_35px_rgba(15,23,42,0.06)] transition hover:-translate-y-0.5 hover:border-blue-100 hover:shadow-[0_16px_40px_rgba(15,23,42,0.09)] sm:p-6">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {dossier.flow && <p className="text-xs font-bold uppercase tracking-wider text-blue-700">{dossier.flow}</p>}
                      {(toonOpenstaand || dossier.type === "Fotodossier" || dossier.type === "Afstapping") && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${typeKleur[dossier.type]}`}>{dossier.type}</span>}
                    </div>
                    <h2 className="mt-1 break-words text-xl font-bold text-slate-900">{dossier.naam}</h2>
                    <p className="mt-2 text-sm text-slate-500">{dossier.details}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!toonPrullenmand && (
                      <Link href={dossier.href} prefetch={dossier.type === "105 - roken" ? false : undefined} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                        {dossier.type === "105 - roken" ? "Hervatten" : "Openen"}<span className="sr-only">: {[dossier.flow, dossier.naam].filter(Boolean).join(", ")}</span>
                      </Link>
                    )}
                    {dossier.type === "Inspectie" && <InspectieActies inspectieId={dossier.id} verwijderd={toonPrullenmand} />}
                    {(dossier.type === "Fotodossier" || dossier.type === "Afstapping") && (
                      <AfstappingPrullenmandActies afstappingId={dossier.id} flow={dossier.flow || dossier.naam}
                        verwijderdOp={dossier.verwijderdOp ?? null} dossierType={dossier.type} />
                    )}
                    {toonOpenstaand && dossier.type === "105 - roken" && <RokenConceptActies conceptId={dossier.id} flow={dossier.flow} nummerplaat={dossier.naam} />}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        {toonPrullenmand && (
          <p className="mt-5 text-sm text-slate-500">
            Gewone inspecties in de prullenmand worden na 30 dagen definitief verwijderd, inclusief foto’s.
            Afstappingen en fotodossiers blijven staan tot je ze terugzet of definitief verwijdert.
          </p>
        )}
      </div>
    </main>
  );
}
