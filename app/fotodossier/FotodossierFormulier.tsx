"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";

import AppBalk from "@/app/componenten/AppBalk";
import FotodossierEditor from "@/app/componenten/fotodossier/FotodossierEditor";
import { useFotoBestanden } from "@/app/componenten/fotodossier/useFotoBestanden";
import { laadFotoConcepten, useFotoOpslag } from "@/app/componenten/fotodossier/useFotoOpslag";
import { ontbrekendFotobijschrift, verplaatsDossierfoto, type AfstappingFoto, type FotoConcept } from "@/lib/afstapping-fotos";
import { fotodossierHref, MAX_FOTODOSSIER_ADRES, MAX_FOTODOSSIER_FLOW, valideerFotodossierBasis, type FotodossierBasis } from "@/lib/fotodossier";

import { bewaarFotodossier, maakFotodossierConcept } from "./actions";

const veld = "mt-1.5 min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-950 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";
const kaart = "rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";

export default function FotodossierFormulier({ dossierId, initieleBasis, initieleFotos }: {
  dossierId?: string;
  initieleBasis: FotodossierBasis;
  initieleFotos: AfstappingFoto[];
}) {
  const [basis, setBasis] = useState(initieleBasis);
  const [bewaardId, setBewaardId] = useState(dossierId);
  const [fotos, setFotos] = useState<FotoConcept[]>(() => dossierId ? laadFotoConcepten(dossierId, initieleFotos) : []);
  const [status, setStatus] = useState("");
  const [fout, setFout] = useState("");
  const [bezig, setBezig] = useState<"fotos" | "opslaan" | "exporteren" | null>(null);
  const [nietOpgeslagen, setNietOpgeslagen] = useState(false);
  const actieBezig = useRef(false);
  const aanmaakId = useRef<string | null>(null);
  const { maakFotoConcepten, geefFotoUrlVrij } = useFotoBestanden();
  const { planMetadata, markeerVerwijderd, uploadFotoBestanden, voegBewaardeFotosToe } = useFotoOpslag(initieleFotos, setFotos, geefFotoUrlVrij);
  const fotosWachten = fotos.filter((foto) => foto.bestand).length;
  const bevestigingNodig = nietOpgeslagen || fotosWachten > 0;

  useEffect(() => {
    if (!bevestigingNodig) return;
    const waarschuw = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener("beforeunload", waarschuw);
    return () => window.removeEventListener("beforeunload", waarschuw);
  }, [bevestigingNodig]);

  function bevestigVerlaten() {
    if (fotosWachten) return window.confirm("Nog niet alle foto’s zijn bewaard. Als je dit scherm verlaat, moet je die foto’s opnieuw toevoegen. Toch verlaten?");
    return !nietOpgeslagen || window.confirm("Je wijzigingen in dit fotodossier zijn nog niet opgeslagen. Toch verlaten?");
  }

  function wisFeedback() {
    setStatus("");
    setFout("");
  }

  function wijzigInvoer() {
    wisFeedback();
    setNietOpgeslagen(true);
  }

  function voegFotosToe(bestanden: File[]) {
    if (actieBezig.current || !bestanden.length) return;
    const { toegevoegd, fout } = maakFotoConcepten(bestanden, fotos, "DOSSIER");
    setStatus("");
    setFout(fout);
    if (toegevoegd.length) {
      const volgendeFotos = [...fotos, ...toegevoegd];
      setFotos(volgendeFotos);
      void bewaarNieuweFotos(volgendeFotos);
    }
  }

  function verwijderFoto(id: string) {
    const foto = fotos.find((item) => item.id === id);
    if (!foto || actieBezig.current) return;
    markeerVerwijderd(foto);
    geefFotoUrlVrij(foto.url);
    wijzigInvoer();
    setFotos((huidig) => huidig.filter((item) => item.id !== id));
  }

  function wijzigFoto(id: string, wijziging: Partial<Pick<FotoConcept, "omschrijving" | "markeringen" | "pijlen" | "rotatie">>) {
    if (actieBezig.current) return;
    wijzigInvoer();
    setFotos((huidig) => huidig.map((foto) => foto.id === id ? { ...foto, ...wijziging } : foto));
  }

  function controleerInvoer(voorExport: boolean) {
    wisFeedback();
    const resultaat = valideerFotodossierBasis(basis, !voorExport && (!!bewaardId || fotos.length > 0));
    if ("fout" in resultaat) {
      setFout(resultaat.fout);
      document.getElementById(`fotodossier-${resultaat.veld}`)?.focus();
      return null;
    }
    if (voorExport && !fotos.length) {
      setFout("Voeg minstens één foto toe.");
      return null;
    }
    const ontbrekend = voorExport ? ontbrekendFotobijschrift(fotos) : null;
    if (ontbrekend) {
      setFout(ontbrekend.melding);
      document.getElementById(ontbrekend.veldId)?.focus();
      return null;
    }
    return resultaat.basis;
  }

  async function zorgVoorDossier(gegevens: FotodossierBasis) {
    if (bewaardId) return bewaardId;
    const id = (aanmaakId.current ??= crypto.randomUUID());
    const resultaat = await maakFotodossierConcept(id, gegevens);
    if ("fout" in resultaat) throw new Error(resultaat.fout);
    window.history.replaceState(null, "", fotodossierHref(id));
    setBewaardId(id);
    return id;
  }

  async function uploadWachtendeFotos(id: string, lijst: FotoConcept[]) {
    const fotofout = await uploadFotoBestanden(id, lijst, setStatus);
    if (fotofout) throw new Error(fotofout);
  }

  async function bewaarNieuweFotos(lijst: FotoConcept[]) {
    actieBezig.current = true;
    setBezig("fotos");
    setStatus("Foto’s automatisch bewaren…");
    try {
      const huidigeBasis = valideerFotodossierBasis(basis, true);
      const gegevens = "basis" in huidigeBasis ? huidigeBasis.basis : { ...initieleBasis, adres: "", flow: "" };
      const id = await zorgVoorDossier(gegevens);
      await uploadWachtendeFotos(id, lijst);
      setStatus("Foto’s bewaard onder Inspecties.");
    } catch (error) {
      setStatus("");
      const detail = error instanceof Error ? error.message : "De upload is niet gelukt.";
      setFout(`${detail} Laat dit scherm open en kies ‘Fotodossier opslaan’ om de ontbrekende foto’s opnieuw te bewaren.`);
    } finally {
      actieBezig.current = false;
      setBezig(null);
    }
  }

  async function opslaan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (actieBezig.current) return;
    const gegevens = controleerInvoer(false);
    if (!gegevens) return;
    actieBezig.current = true;
    setBezig("opslaan");
    setStatus("Fotodossier opslaan…");
    try {
      const id = await zorgVoorDossier(gegevens);
      await uploadWachtendeFotos(id, fotos);
      const plan = planMetadata(fotos);
      setStatus("Fotovolgorde opslaan…");
      const resultaat = await bewaarFotodossier({
        id, basis: gegevens, fotoWijzigingen: plan.wijzigingen, verwijderdeIds: plan.teVerwijderen, fotoIds: fotos.map(({ id }) => id),
      });
      if ("fout" in resultaat) throw new Error(resultaat.fout);
      plan.bevestig();
      voegBewaardeFotosToe(id, resultaat.extraFotos);
      setNietOpgeslagen(false);
      const extra = resultaat.extraFotos.length;
      setStatus(extra
        ? `Jouw volgorde is opgeslagen. ${extra === 1 ? "Eén eerder bewaarde foto staat" : `${extra} eerder bewaarde foto’s staan`} achteraan.`
        : "Fotodossier en fotovolgorde opgeslagen onder Inspecties.");
    } catch (error) {
      setStatus("");
      setFout(error instanceof Error ? error.message : "Het fotodossier kon niet worden opgeslagen.");
    } finally {
      actieBezig.current = false;
      setBezig(null);
    }
  }

  async function exporteer() {
    if (actieBezig.current) return;
    const gegevens = controleerInvoer(true);
    if (!gegevens) return;
    actieBezig.current = true;
    setBezig("exporteren");
    setStatus("PDF voorbereiden…");
    try {
      const { downloadFotodossierPdf } = await import("@/app/componenten/fotodossier/download-pdf");
      await downloadFotodossierPdf(gegevens, fotos,
        (nummer, totaal) => setStatus(`Foto’s in PDF verwerken: ${nummer} / ${totaal}`));
      setStatus("Fotodossier geëxporteerd.");
    } catch (error) {
      setStatus("");
      setFout(error instanceof Error ? error.message : "De PDF kon niet worden aangemaakt.");
    } finally {
      actieBezig.current = false;
      setBezig(null);
    }
  }

  return (
    <main className="tww-canvas min-h-screen">
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6 lg:px-8">
        <AppBalk bevestigVerlaten={bevestigVerlaten} />

        <form onSubmit={opslaan} className="mt-5 space-y-4">
          <fieldset disabled={bezig === "opslaan" || bezig === "exporteren"} className="min-w-0">
            <section className={kaart} aria-labelledby="fotodossier-titel">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 id="fotodossier-titel" className="text-3xl font-extrabold leading-tight tracking-tight text-slate-950 sm:text-4xl">Fotodossier</h1>
                  <p className="mt-1 text-sm text-slate-600">Nieuwe foto’s worden automatisch bewaard. Bewaar bijschriften en volgorde met ‘Fotodossier opslaan’.</p>
                </div>
                {bewaardId ? <Link href="/fotodossier" onNavigate={(event) => { if (!bevestigVerlaten()) event.preventDefault(); }}
                  className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50">Nieuw fotodossier</Link> : null}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <label className="text-sm font-semibold text-slate-700">Locatie
                  <input id="fotodossier-adres" value={basis.adres} maxLength={MAX_FOTODOSSIER_ADRES} placeholder="Straat, nummer en plaats" className={veld}
                    onChange={(event) => { setBasis({ ...basis, adres: event.target.value }); wijzigInvoer(); }} />
                </label>
                <label className="text-sm font-semibold text-slate-700">Datum foto’s
                  <input id="fotodossier-datum" type="date" value={basis.datum} required className={veld}
                    onChange={(event) => { setBasis({ ...basis, datum: event.target.value }); wijzigInvoer(); }} />
                </label>
                <label className="text-sm font-semibold text-slate-700">Flownummer <span className="font-normal text-slate-500">(optioneel)</span>
                  <input id="fotodossier-flow" value={basis.flow} maxLength={MAX_FOTODOSSIER_FLOW} placeholder="02/2026/1234" className={veld}
                    onChange={(event) => { setBasis({ ...basis, flow: event.target.value }); wijzigInvoer(); }} />
                </label>
              </div>
            </section>
          </fieldset>

          <fieldset disabled={!!bezig} className="min-w-0">
            <section aria-label="Foto’s en bijschriften" className={kaart}>
              <FotodossierEditor adres={basis.adres} fotos={fotos} kanFotosToevoegen={!bezig}
                onVoegFotosToe={voegFotosToe} onVerwijderFoto={verwijderFoto}
                onWijzigBijschrift={(id, omschrijving) => wijzigFoto(id, { omschrijving })}
                onWijzigMarkeringen={(id, markeringen, pijlen, rotatie) => wijzigFoto(id, { markeringen, pijlen, rotatie })}
                onVerplaatsFoto={(fotoId, doelId) => {
                  if (actieBezig.current) return;
                  wijzigInvoer();
                  setFotos((huidig) => verplaatsDossierfoto(huidig, fotoId, doelId));
                }} bewaarHint="Sla het fotodossier op om de volgorde te bewaren." />
            </section>
          </fieldset>

          <div data-foto-actie-balk className="sticky bottom-0 z-30 flex flex-wrap items-center justify-end gap-3 rounded-t-xl border border-slate-200 bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(15,23,42,0.08)] backdrop-blur">
            {fout ? <p role="alert" className="mr-auto text-sm font-semibold text-red-700">{fout}</p> : null}
            {status || fotosWachten ? <p role="status" className="mr-auto text-sm font-semibold text-slate-700">
              {status || `Nog ${fotosWachten} ${fotosWachten === 1 ? "foto" : "foto’s"} niet bewaard.`}
            </p> : null}
            <button type="submit" disabled={!!bezig} className="min-h-11 rounded-xl bg-blue-700 px-5 py-2.5 font-bold text-white hover:bg-blue-800 disabled:opacity-60">
              {bezig === "opslaan" ? "Opslaan…" : "Fotodossier opslaan"}
            </button>
            <button type="button" disabled={!!bezig} onClick={() => void exporteer()} className="min-h-11 rounded-xl bg-emerald-700 px-5 py-2.5 font-bold text-white hover:bg-emerald-800 disabled:opacity-60">
              {bezig === "exporteren" ? "PDF maken…" : "PDF genereren"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
