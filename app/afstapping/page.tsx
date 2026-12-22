import Link from "next/link";

import AppBalk from "@/app/componenten/AppBalk";
import { vereisGebruiker } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import AfstappingPrullenmandActies from "./AfstappingPrullenmandActies";

export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<{ prullenmand?: string }> };
const datumPrullenmand = new Intl.DateTimeFormat("nl-BE", { dateStyle: "short", timeZone: "Europe/Brussels" });

function formatteerDatum(datum: string): string {
  const delen = datum.split("-");
  return delen.length === 3 ? `${delen[2]}/${delen[1]}/${delen[0]}` : datum;
}

export default async function AfstappingenPagina({ searchParams }: Props) {
  const gebruiker = await vereisGebruiker();
  const toonPrullenmand = (await searchParams).prullenmand === "1";
  const afstappingen = await prisma.afstapping.findMany({
    where: { gebruikerId: gebruiker.id, losFotodossier: false, verwijderdOp: toonPrullenmand ? { not: null } : null },
    select: { id: true, flow: true, onderneming: true, adres: true, afstappingsdatum: true, verwijderdOp: true },
    orderBy: toonPrullenmand ? { verwijderdOp: "desc" } : { gewijzigdOp: "desc" },
  });

  return (
    <main className="tww-canvas min-h-screen">
      <div className="mx-auto max-w-5xl px-5 pb-8 pt-6 sm:px-8">
        <AppBalk />

        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-950">{toonPrullenmand ? "Verwijderde afstappingen" : "Afstappingen"}</h1>
            <p className="mt-2 text-slate-600">
              {toonPrullenmand
                ? "Zet een dossier terug of verwijder het definitief uit de actieve app."
                : "Bewaar de kerngegevens, betrokken personen en opmerkingen van een afstapping."}
            </p>
            {!toonPrullenmand && afstappingen.length > 0 && (
              <p className="mt-2 text-sm text-slate-600">
                Bij verwijderen gaat de afstapping naar de prullenmand. Een ingevuld rijksregisternummer wordt meteen gewist en komt bij terugzetten niet terug.
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link href={toonPrullenmand ? "/afstapping" : "/afstapping?prullenmand=1"}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              {toonPrullenmand ? "Actieve afstappingen" : "Prullenmand"}
            </Link>
            {!toonPrullenmand && (
              <Link href="/afstapping/nieuw"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-800">
                Nieuwe afstapping
              </Link>
            )}
          </div>
        </div>

        {afstappingen.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm">
            {toonPrullenmand ? "De prullenmand is leeg." : "Er zijn geen actieve afstappingen."}
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {afstappingen.map((afstapping) => (
              <article
                key={afstapping.id}
                className="rounded-2xl border border-white bg-white/95 p-5 shadow-[0_10px_35px_rgba(15,23,42,0.06)] transition hover:-translate-y-0.5 hover:border-blue-100 hover:shadow-[0_16px_40px_rgba(15,23,42,0.09)] sm:p-6"
              >
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-700">{afstapping.flow}</p>
                    <h2 className="mt-1 truncate text-xl font-bold text-slate-900">{afstapping.onderneming}</h2>
                    <p className="mt-2 text-sm text-slate-500">
                      {formatteerDatum(afstapping.afstappingsdatum)} · {afstapping.verwijderdOp
                        ? `Verwijderd op ${datumPrullenmand.format(afstapping.verwijderdOp)}`
                        : afstapping.adres}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-start gap-2">
                    {!toonPrullenmand && (
                      <Link href={`/afstapping/uitvoeren?id=${afstapping.id}`}
                        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800">
                        Openen
                      </Link>
                    )}
                    <AfstappingPrullenmandActies afstappingId={afstapping.id} flow={afstapping.flow}
                      verwijderdOp={afstapping.verwijderdOp?.toISOString() ?? null} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        {toonPrullenmand && (
          <p className="mt-5 text-sm leading-6 text-slate-600">
            Dossiers blijven hier staan tot je ze terugzet of definitief verwijdert. Eerder gedownloade PDF’s worden niet gewist. Back-ups kunnen nog tijdelijk een kopie bevatten.
          </p>
        )}
      </div>
    </main>
  );
}
