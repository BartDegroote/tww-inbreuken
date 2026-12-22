"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import AppBalk from "@/app/componenten/AppBalk";
import { normaliseerSchrijven, SCHRIJVEN_AFZENDER, SCHRIJVEN_MAX_LENGTES, schrijvenKenmerk, type SchrijvenGegevens } from "@/lib/opstellen-schrijven";
import { MAX_FLOW_VOLGNUMMER_TEKENS } from "@/lib/roken-concept";

type SchrijvenVelden = Omit<SchrijvenGegevens, "flow"> & { flowJaar: string; flowNummer: string };
const veld = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-950 shadow-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

export default function SchrijvenFormulier({ jaar }: { jaar: string }) {
  const [gegevens, setGegevens] = useState<SchrijvenVelden>({
    onderneming: "", persoon: "", adres: "", onderwerp: "", inhoud: "", flowJaar: jaar, flowNummer: "",
  });
  const [geexporteerd, setGeexporteerd] = useState<SchrijvenVelden>();
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const exportBezig = useRef(false);
  const nietGeexporteerd = gegevens !== geexporteerd && Object.entries(gegevens).some(([sleutel, waarde]) => sleutel !== "flowJaar" && waarde.trim());

  useEffect(() => {
    if (!nietGeexporteerd) return;
    const waarschuw = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener("beforeunload", waarschuw);
    return () => window.removeEventListener("beforeunload", waarschuw);
  }, [nietGeexporteerd]);

  function wijzig(sleutel: keyof SchrijvenVelden, tekst: string) {
    setGegevens((huidig) => ({ ...huidig, [sleutel]: tekst }));
    setFout("");
  }

  async function exporteer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (exportBezig.current) return;
    const brief = normaliseerSchrijven(gegevens);
    const ontbreekt = (["onderneming", "adres", "onderwerp", "inhoud"] as const).find((sleutel) => !brief[sleutel]);
    if (ontbreekt) {
      setFout("Vul de onderneming, het adres, het onderwerp en de inhoud van je brief in.");
      document.getElementById(`schrijven-${ontbreekt}`)?.focus();
      return;
    }
    try {
      brief.flow = schrijvenKenmerk(gegevens.flowJaar, gegevens.flowNummer);
    } catch (error) {
      setFout(error instanceof Error ? error.message : "Controleer Ons kenmerk.");
      document.getElementById("schrijven-flowjaar")?.focus();
      return;
    }
    exportBezig.current = true;
    setBezig(true);
    setFout("");
    try {
      const { downloadSchrijvenPdf } = await import("@/lib/schrijven-pdf");
      await downloadSchrijvenPdf(brief);
      setGeexporteerd(gegevens);
    } catch (error) {
      setFout(error instanceof Error ? error.message : "De PDF kon niet worden aangemaakt. Probeer opnieuw.");
    } finally {
      exportBezig.current = false;
      setBezig(false);
    }
  }

  return (
    <main className="tww-canvas min-h-screen">
      <div className="mx-auto max-w-4xl px-4 pb-12 pt-6 sm:px-6 lg:px-8">
        <AppBalk bevestigVerlaten={() => !nietGeexporteerd || window.confirm("Je brief is nog niet als PDF geëxporteerd. Toch verlaten?")} />
        <section className="mt-5 overflow-hidden rounded-2xl border border-white/80 bg-white shadow-sm" aria-labelledby="schrijven-titel">
          <div className="border-b border-slate-200 px-5 py-5 sm:px-7">
            <h1 id="schrijven-titel" className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">Opstellen schrijven</h1>
            <p className="mt-1 text-sm leading-6 text-slate-600">Maak een vrije brief op het briefpapier van de arbeidsinspectie.</p>
          </div>
          <form onSubmit={exporteer}>
            <fieldset disabled={bezig} className="space-y-5 px-5 py-5 sm:px-7">
              <section aria-labelledby="schrijven-geadresseerde" className="space-y-3">
                <h2 id="schrijven-geadresseerde" className="text-sm font-bold text-slate-900">Geadresseerde</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-sm font-medium text-slate-700">Onderneming
                    <input id="schrijven-onderneming" value={gegevens.onderneming} onChange={(e) => wijzig("onderneming", e.target.value)}
                      maxLength={SCHRIJVEN_MAX_LENGTES.onderneming} autoComplete="section-geadresseerde organization" className={veld} required />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                    <span>Persoon <span className="font-normal text-slate-500">(optioneel)</span></span>
                    <input id="schrijven-persoon" value={gegevens.persoon} onChange={(e) => wijzig("persoon", e.target.value)}
                      maxLength={SCHRIJVEN_MAX_LENGTES.persoon} autoComplete="section-geadresseerde name" className={veld} />
                  </label>
                </div>
                <label className="grid gap-1.5 text-sm font-medium text-slate-700">Adres
                  <textarea id="schrijven-adres" value={gegevens.adres} onChange={(e) => wijzig("adres", e.target.value)}
                    maxLength={SCHRIJVEN_MAX_LENGTES.adres} autoComplete="section-geadresseerde street-address"
                    rows={2} placeholder={"Straat en huisnummer\nPostcode en plaats"} className={`${veld} resize-y`} required />
                </label>
              </section>
              <fieldset className="min-w-0">
                <legend className="text-sm font-bold text-slate-900">
                  Ons kenmerk <span className="font-normal text-slate-500">(optioneel)</span>
                </legend>
                <div className="mt-1.5 grid max-w-64 grid-cols-[2.75rem_auto_4.5rem_auto_minmax(0,1fr)] items-center gap-1.5">
                  <span className="grid min-h-11 place-items-center rounded-lg border border-slate-300 bg-slate-100 text-sm font-bold text-slate-700">02</span>
                  <span aria-hidden="true" className="text-slate-400">/</span>
                  <input id="schrijven-flowjaar" aria-label="Jaar van het flownummer" inputMode="numeric" maxLength={4}
                    value={gegevens.flowJaar} onChange={(e) => wijzig("flowJaar", e.target.value.replace(/\D/g, "").slice(0, 4))}
                    className={`${veld} text-center`} />
                  <span aria-hidden="true" className="text-slate-400">/</span>
                  <input aria-label="Volgnummer van het flownummer" inputMode="numeric" maxLength={MAX_FLOW_VOLGNUMMER_TEKENS} placeholder="123"
                    value={gegevens.flowNummer} onChange={(e) => wijzig("flowNummer", e.target.value.replace(/\D/g, "").slice(0, MAX_FLOW_VOLGNUMMER_TEKENS))}
                    className={veld} />
                </div>
              </fieldset>
              <label className="grid gap-1.5 text-sm font-bold text-slate-900">Onderwerp
                <input id="schrijven-onderwerp" value={gegevens.onderwerp} onChange={(e) => wijzig("onderwerp", e.target.value)}
                  maxLength={SCHRIJVEN_MAX_LENGTES.onderwerp} className={`${veld} font-bold`} required />
              </label>
              <label className="grid gap-1.5 text-sm font-bold text-slate-900">Inhoud
                <textarea id="schrijven-inhoud" value={gegevens.inhoud} onChange={(e) => wijzig("inhoud", e.target.value)}
                  maxLength={SCHRIJVEN_MAX_LENGTES.inhoud} rows={10} className={`${veld} min-h-44 resize-y font-normal leading-relaxed`} required />
              </label>
              <div className="border-l-2 border-blue-200 pl-3 text-sm text-slate-700">
                <p>{SCHRIJVEN_AFZENDER.naam}</p>
                <p className="text-slate-500">{SCHRIJVEN_AFZENDER.titel}</p>
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:px-7">
              {fout ? <p role="alert" className="text-sm font-medium text-red-700">{fout}</p>
                : gegevens === geexporteerd ? <p role="status" className="text-sm font-medium text-emerald-800">De PDF is aangemaakt.</p>
                  : <p className="text-sm text-slate-600">Je brief wordt niet in de app opgeslagen.</p>}
              <button type="submit" disabled={bezig} className="ml-auto min-h-11 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60">
                {bezig ? "PDF maken…" : "PDF genereren"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
