"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import AppBalk from "@/app/componenten/AppBalk";
import FotoAnnotatieEditor from "@/app/inspecties/uitvoeren/FotoAnnotatieEditor";
import InspectieFotoLijst from "@/app/inspecties/uitvoeren/InspectieFotoLijst";
import type { InspectieFoto } from "@/app/inspecties/uitvoeren/InspectieUitvoerenClient";
import { isAfstappingFotobestand } from "@/lib/afstapping-fotos";
import { briefTekst, type BriefAlinea } from "@/lib/brief-inhoud";
import { verplaatsInspectieFoto } from "@/lib/inspectie-fotos";
import {
  MAX_BRIEFFOTOS, normaliseerSchrijven, SCHRIJVEN_AFZENDER, SCHRIJVEN_BRIEFTYPES, SCHRIJVEN_MAX_LENGTES,
  SCHRIJVEN_VERPLICHT, schrijvenKenmerk, type SchrijvenGegevens,
} from "@/lib/opstellen-schrijven";
import { MAX_FLOW_VOLGNUMMER_TEKENS } from "@/lib/roken-concept";

import BriefTeksteditor from "./BriefTeksteditor";

type SchrijvenVelden = Omit<SchrijvenGegevens, "flow" | "inhoud"> & { flowJaar: string; flowNummer: string };
type BriefMomentopname = { gegevens: SchrijvenVelden; alineas: BriefAlinea[]; fotos: InspectieFoto[] };
const veld = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-950 shadow-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

export default function SchrijvenFormulier({ jaar }: { jaar: string }) {
  const [gegevens, setGegevens] = useState<SchrijvenVelden>({
    onderneming: "", persoon: "", straat: "", huisnummer: "", postcode: "", plaats: "",
    onderwerp: "", brieftype: SCHRIJVEN_BRIEFTYPES[0].code, flowJaar: jaar, flowNummer: "",
  });
  const [alineas, setAlineas] = useState<BriefAlinea[]>([]);
  const [fotos, setFotos] = useState<InspectieFoto[]>([]);
  const [fotoInEditor, setFotoInEditor] = useState<InspectieFoto | null>(null);
  const [geexporteerd, setGeexporteerd] = useState<BriefMomentopname>();
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [fotoMelding, setFotoMelding] = useState("");
  const exportBezig = useRef(false);
  const inhoud = briefTekst(alineas);
  const isGeexporteerd = gegevens === geexporteerd?.gegevens && alineas === geexporteerd.alineas && fotos === geexporteerd.fotos;
  const nietGeexporteerd = !isGeexporteerd && (fotos.length > 0 || !!inhoud.trim() || Object.entries(gegevens)
    .some(([sleutel, waarde]) => sleutel !== "flowJaar" && sleutel !== "brieftype" && waarde.trim()));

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

  function voegFotosToe(bestanden: File[]) {
    if (!bestanden.length || exportBezig.current) return;
    const geldig = bestanden.filter(isAfstappingFotobestand);
    const ruimte = Math.max(0, MAX_BRIEFFOTOS - fotos.length);
    const nieuw = geldig.slice(0, ruimte).map((bestand) => ({ id: crypto.randomUUID(), naam: bestand.name, bestand }));
    setFotos((huidig) => [...huidig, ...nieuw]);
    setFotoMelding(geldig.length !== bestanden.length
      ? "Niet-ondersteunde bestanden zijn overgeslagen. Kies bijvoorbeeld een JPG- of PNG-foto."
      : geldig.length > ruimte ? `Per brief kun je maximaal ${MAX_BRIEFFOTOS} foto’s toevoegen.` : "");
  }

  async function exporteer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (exportBezig.current) return;
    const brief = normaliseerSchrijven({ ...gegevens, inhoud });
    const ontbreekt = SCHRIJVEN_VERPLICHT.find((sleutel) => !brief[sleutel]);
    if (ontbreekt) {
      setFout("Vul de onderneming, het adres, het onderwerp en de inhoud van je brief in.");
      document.getElementById(`schrijven-${ontbreekt}`)?.focus();
      return;
    }
    if (inhoud.length > SCHRIJVEN_MAX_LENGTES.inhoud) {
      setFout(`De brieftekst mag maximaal ${SCHRIJVEN_MAX_LENGTES.inhoud.toLocaleString("nl-BE")} tekens bevatten.`);
      document.getElementById("schrijven-inhoud")?.focus();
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
      await downloadSchrijvenPdf(brief, alineas, fotos);
      setGeexporteerd({ gegevens, alineas, fotos });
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
            <h1 id="schrijven-titel" className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">Brief opmaken</h1>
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
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
                    <label className="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">Straat
                      <input id="schrijven-straat" value={gegevens.straat} onChange={(e) => wijzig("straat", e.target.value)}
                        maxLength={SCHRIJVEN_MAX_LENGTES.straat} className={veld} required />
                    </label>
                    <label className="grid gap-1.5 text-sm font-medium text-slate-700">Huisnummer
                      <input id="schrijven-huisnummer" value={gegevens.huisnummer} onChange={(e) => wijzig("huisnummer", e.target.value)}
                        maxLength={SCHRIJVEN_MAX_LENGTES.huisnummer} placeholder="12 bus 3" className={veld} required />
                    </label>
                  </div>
                  <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
                    <label className="grid gap-1.5 text-sm font-medium text-slate-700">Postcode
                      <input id="schrijven-postcode" value={gegevens.postcode} onChange={(e) => wijzig("postcode", e.target.value)}
                        maxLength={SCHRIJVEN_MAX_LENGTES.postcode} autoComplete="section-geadresseerde postal-code" className={veld} required />
                    </label>
                    <label className="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">Plaats
                      <input id="schrijven-plaats" value={gegevens.plaats} onChange={(e) => wijzig("plaats", e.target.value)}
                        maxLength={SCHRIJVEN_MAX_LENGTES.plaats} autoComplete="section-geadresseerde address-level2" className={veld} required />
                    </label>
                  </div>
                </div>
              </section>
              <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]">
                <label className="grid min-w-0 gap-1.5 text-sm font-bold text-slate-900">Brieftype
                  <select value={gegevens.brieftype} onChange={(e) => wijzig("brieftype", e.target.value)}
                    className={veld} required>
                    {SCHRIJVEN_BRIEFTYPES.map(({ code, naam }) => (
                      <option key={code} value={code}>{code} - {naam}</option>
                    ))}
                  </select>
                </label>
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
              </div>
              <label className="grid gap-1.5 text-sm font-bold text-slate-900">Onderwerp
                <input id="schrijven-onderwerp" value={gegevens.onderwerp} onChange={(e) => wijzig("onderwerp", e.target.value)}
                  maxLength={SCHRIJVEN_MAX_LENGTES.onderwerp} className={`${veld} font-bold`} required />
              </label>
              <BriefTeksteditor disabled={bezig} onChange={(waarde) => { setAlineas(waarde); setFout(""); }} />
              <section aria-labelledby="brief-fotos-titel" className="space-y-2.5">
                <h2 id="brief-fotos-titel" className="text-sm font-bold text-slate-900">Foto’s <span className="font-normal text-slate-500">(optioneel)</span></h2>
                <InspectieFotoLijst fotos={fotos} maximum={MAX_BRIEFFOTOS} onToevoegen={voegFotosToe}
                  onVerplaats={(id, doel) => setFotos((huidig) => verplaatsInspectieFoto(huidig, id, doel))}
                  onBewerken={setFotoInEditor}
                  onVerwijder={(id) => { setFotos((huidig) => huidig.filter((foto) => foto.id !== id)); setFotoMelding(""); }}
                  hulp="De foto’s komen in deze volgorde na de tekst, vóór de ondertekening." />
                {fotoMelding && <p role="status" className="text-xs text-amber-800">{fotoMelding}</p>}
              </section>
              <div className="border-l-2 border-blue-200 pl-3 text-sm text-slate-700">
                <p>{SCHRIJVEN_AFZENDER.naam}</p>
                <p className="text-slate-500">{SCHRIJVEN_AFZENDER.titel}</p>
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:px-7">
              {fout ? <p role="alert" className="text-sm font-medium text-red-700">{fout}</p>
                : isGeexporteerd ? <p role="status" className="text-sm font-medium text-emerald-800">De PDF is aangemaakt.</p>
                  : <p className="text-sm text-slate-600">Je brief wordt niet in de app opgeslagen.</p>}
              <button type="submit" disabled={bezig} className="ml-auto min-h-11 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60">
                {bezig ? "PDF maken…" : "PDF genereren"}
              </button>
            </div>
          </form>
        </section>
        {fotoInEditor && <FotoAnnotatieEditor foto={fotoInEditor} onAnnuleren={() => setFotoInEditor(null)}
          onOpslaan={(bestand) => {
            setFotos((huidig) => huidig.map((foto) => foto.id === fotoInEditor.id ? { ...foto, naam: bestand.name, bestand } : foto));
            setFotoInEditor(null);
          }} />}
      </div>
    </main>
  );
}
