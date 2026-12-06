"use client";

import { useEffect, useRef, useState } from "react";

import {
  bewaarAfstapping,
  bewaarAfstappingFotovolgorde,
  type AfstappingAanvulling,
  type AfstappingOpmerking,
  type Slachtoffergegevens,
} from "@/app/afstapping/actions";
import { valideerAfstappingDocumenten } from "@/lib/afstapping-documenten";
import {
  afstappingFotoUrl,
  ARBEIDSMIDDEL_FOTOS,
  isAfstappingFotobestand,
  MAX_DOSSIERFOTOS,
  verplaatsDossierfoto,
  type AfstappingFoto,
  type AfstappingFotoCategorie,
  type AfstappingFotoWijziging,
} from "@/lib/afstapping-fotos";
import type { AfstappingPersoon } from "@/lib/afstapping-personen";
import { formatteerKboNummer } from "@/lib/kbo-nummer";
import { normaliseerRrn } from "@/lib/rijksregisternummer";

import AfstappingDetails, { type FotoConcept } from "./AfstappingDetails";
import OndernemingenPaneel from "./OndernemingenPaneel";
import OntvangenDocumentenPaneel from "./OntvangenDocumentenPaneel";
import RrnVeld from "./RrnVeld";
import { uploadAfstappingFoto } from "./upload-foto";

type Props = {
  afstapping: { id: string; onderneming: string; adres: string; datum: string; flow: string };
  initielePersonen: AfstappingPersoon[];
  initieleOpmerkingen: AfstappingOpmerking[];
  initieelSlachtoffer: Slachtoffergegevens;
  heeftSlachtofferRrn: boolean;
  rrnOpslagIngeschakeld: boolean;
  initieleAanvulling: AfstappingAanvulling;
  auditoraatNaamopties: string[];
  initieleFotos: AfstappingFoto[];
};

type Paneel = "personen" | "slachtoffer" | "opmerkingen" | "ondernemingen";
const persoonVeld = "mt-2 min-h-11 w-full min-w-0 rounded-lg border border-blue-200 bg-white px-3 py-2 text-base font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

function fotoMetaSleutel(foto: AfstappingFoto) {
  return JSON.stringify([foto.omschrijving.trim(), foto.markeringen, foto.pijlen]);
}

function nieuwId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function Kaart({
  titel,
  subtitel,
  kleur,
  open,
  gevuld,
  pictogram,
  onClick,
}: {
  titel: string;
  subtitel: string;
  kleur: "blauw" | "amber" | "violet" | "teal";
  open: boolean;
  gevuld: boolean;
  pictogram: string;
  onClick: () => void;
}) {
  const stijlen = {
    blauw: open ? "border-blue-500 bg-blue-100 text-blue-950" : "border-blue-200 bg-white text-slate-800 hover:bg-blue-50",
    amber: open ? "border-amber-500 bg-amber-100 text-amber-950" : "border-amber-200 bg-white text-slate-800 hover:bg-amber-50",
    violet: open ? "border-violet-500 bg-violet-100 text-violet-950" : "border-violet-200 bg-white text-slate-800 hover:bg-violet-50",
    teal: open ? "border-teal-500 bg-teal-100 text-teal-950" : "border-teal-200 bg-white text-slate-800 hover:bg-teal-50",
  };

  return (
    <button type="button" aria-expanded={open} onClick={onClick} className={`flex min-h-20 items-center gap-3 rounded-xl border px-4 py-3 text-left transition focus:outline-none focus:ring-4 focus:ring-blue-100 ${stijlen[kleur]}`}>
      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-xl shadow-sm" aria-hidden="true">
        {pictogram}
        {gevuld && <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-xs font-bold text-white">✓</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{titel}</span>
        <span className="mt-0.5 block text-xs opacity-70">{subtitel}</span>
      </span>
      <span aria-hidden="true" className={`text-sm transition-transform ${open ? "rotate-180" : ""}`}>⌄</span>
    </button>
  );
}

export default function AfstappingClient({ afstapping, initielePersonen, initieleOpmerkingen, initieelSlachtoffer, heeftSlachtofferRrn, rrnOpslagIngeschakeld, initieleAanvulling, auditoraatNaamopties, initieleFotos }: Props) {
  const [openPaneel, setOpenPaneel] = useState<Paneel | null>(null);
  const [documentenOpen, setDocumentenOpen] = useState(false);
  const [personen, setPersonen] = useState(initielePersonen);
  const [slachtoffer, setSlachtoffer] = useState(initieelSlachtoffer);
  const [rrnBewaard, setRrnBewaard] = useState(heeftSlachtofferRrn);
  const [opmerkingen, setOpmerkingen] = useState(initieleOpmerkingen);
  const [aanvulling, setAanvulling] = useState(initieleAanvulling);
  const [fotos, setFotos] = useState<FotoConcept[]>(() => initieleFotos.map((foto) => ({
    ...foto,
    url: afstappingFotoUrl(afstapping.id, foto.id),
  })));
  const [bezig, setBezig] = useState(false);
  const [exportBezig, setExportBezig] = useState(false);
  const [melding, setMelding] = useState("");
  const [fout, setFout] = useState("");
  const lokaleUrls = useRef(new Set<string>());
  const gestarteUploads = useRef(new Set<string>());
  const verwijderdeFotoIds = useRef(new Set<string>());
  const volgordeGewijzigd = useRef(false);
  const bewaardeFotoMeta = useRef(new Map(initieleFotos.map((foto) => [foto.id, fotoMetaSleutel(foto)])));
  const aanHetOpslaan = useRef(false);
  const aanHetExporteren = useRef(false);

  useEffect(() => {
    const urls = lokaleUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const naamAantal = personen.filter((persoon) => persoon.naam.trim() || persoon.voornaam.trim() || persoon.achternaam.trim()).length;
  const ondernemingenMetNaam = aanvulling.ondernemingen.filter(({ naam }) => naam.trim());
  const slachtofferGevuld = Boolean(slachtoffer.voornaam.trim() || slachtoffer.naam.trim() || slachtoffer.ongevalsdatum || (slachtoffer.rrn ?? rrnBewaard));
  const opmerkingenGevuld = opmerkingen.some((opmerking) => opmerking.tekst.trim());

  function wisselPaneel(paneel: Paneel) {
    setOpenPaneel((huidig) => (huidig === paneel ? null : paneel));
  }

  function wijzigPersoon(id: string, wijziging: Partial<AfstappingPersoon>) {
    setPersonen((huidig) => huidig.map((persoon) => persoon.id === id ? { ...persoon, ...wijziging } : persoon));
  }

  function voegFotosToe(bestanden: File[], categorie: AfstappingFotoCategorie) {
    if (aanHetOpslaan.current || aanHetExporteren.current || bestanden.length === 0) return;
    setMelding("");
    const fotobestanden = bestanden.filter(isAfstappingFotobestand);
    const ruimte = categorie === "DOSSIER"
      ? MAX_DOSSIERFOTOS - fotos.filter((foto) => foto.categorie === "DOSSIER").length
      : fotos.some((foto) => foto.categorie === categorie) ? 0 : 1;
    const meldingen: string[] = [];
    if (fotobestanden.length < bestanden.length) meldingen.push("Niet-ondersteunde bestanden zijn overgeslagen. Kies een foto, bijvoorbeeld JPG, PNG of WebP.");
    if (fotobestanden.length > ruimte) meldingen.push(`Er passen nog ${ruimte} extra foto’s.`);
    setFout(meldingen.join(" "));

    const toegevoegd = fotobestanden.slice(0, ruimte).map((bestand) => {
      const url = URL.createObjectURL(bestand);
      lokaleUrls.current.add(url);
      return {
        id: crypto.randomUUID(),
        categorie,
        omschrijving: categorie === "DOSSIER" ? "" : ARBEIDSMIDDEL_FOTOS[categorie],
        markeringen: [],
        pijlen: [],
        url,
        bestand,
      };
    });
    setFotos((huidig) => [...huidig, ...toegevoegd]);
  }

  function verwijderFoto(id: string) {
    const foto = fotos.find((item) => item.id === id);
    if (!foto) return;
    if (!foto.bestand || gestarteUploads.current.has(id)) verwijderdeFotoIds.current.add(id);
    if (lokaleUrls.current.delete(foto.url)) URL.revokeObjectURL(foto.url);
    setMelding("");
    setFout("");
    setFotos((huidig) => huidig.filter((item) => item.id !== id));
  }

  function verplaatsFoto(fotoId: string, doelId: string) {
    if (aanHetOpslaan.current || aanHetExporteren.current || fotoId === doelId) return;
    volgordeGewijzigd.current = true;
    setFotos((huidig) => verplaatsDossierfoto(huidig, fotoId, doelId));
    setMelding("");
    setFout("");
  }

  function controleerFotobijschriften(dossierfotos: FotoConcept[]) {
    const ontbrekend = dossierfotos.findIndex((foto) => !foto.omschrijving.trim());
    if (ontbrekend === -1) return true;
    setMelding("");
    setFout(`Vul de omschrijving bij foto ${ontbrekend + 1} in.`);
    document.getElementById(`foto-bijschrift-${dossierfotos[ontbrekend].id}`)?.focus();
    return false;
  }

  async function exporteerPdf() {
    if (aanHetOpslaan.current || aanHetExporteren.current || !controleerFotobijschriften(fotos.filter((foto) => foto.categorie === "DOSSIER"))) return;
    const validatieDocumenten = valideerAfstappingDocumenten(aanvulling.ontvangenDocumenten, new Set(ondernemingenMetNaam.map(({ id }) => id)));
    if ("fout" in validatieDocumenten) {
      setMelding("");
      setFout(validatieDocumenten.fout);
      setDocumentenOpen(true);
      return;
    }
    aanHetExporteren.current = true;
    setExportBezig(true);
    setFout("");
    setMelding("PDF 516 voorbereiden…");
    try {
      const { downloadAfstappingPdf } = await import("./download-pdf");
      const { voornaam, naam, ongevalsdatum } = slachtoffer;
      await downloadAfstappingPdf(
        { basis: afstapping, slachtoffer: { voornaam, naam, ongevalsdatum },
          aanvulling: { ...aanvulling, ontvangenDocumenten: validatieDocumenten.documenten }, personen, opmerkingen },
        fotos,
        (nummer, totaal) => setMelding(`Foto’s in PDF verwerken: ${nummer} / ${totaal}`),
      );
      setMelding("PDF 516 aangemaakt.");
    } catch (error) {
      setMelding("");
      setFout(error instanceof Error ? error.message : "De PDF kon niet worden aangemaakt.");
    } finally {
      aanHetExporteren.current = false;
      setExportBezig(false);
    }
  }

  async function opslaan() {
    if (aanHetOpslaan.current || aanHetExporteren.current) return;
    if (slachtoffer.rrn && !normaliseerRrn(slachtoffer.rrn)) {
      setMelding("");
      setFout("Controleer het rijksregisternummer: het moet 11 geldige cijfers bevatten.");
      setOpenPaneel("slachtoffer");
      requestAnimationFrame(() => document.getElementById("slachtoffer-rrn")?.focus());
      return;
    }
    const dossierfotos = fotos.filter((foto) => foto.categorie === "DOSSIER");
    if (!controleerFotobijschriften(dossierfotos)) return;

    aanHetOpslaan.current = true;
    setBezig(true);
    setMelding("");
    setFout("");
    try {
      const aangepasteFotos = fotos.filter((foto) => !foto.bestand && bewaardeFotoMeta.current.get(foto.id) !== fotoMetaSleutel(foto));
      const fotoWijzigingen: AfstappingFotoWijziging[] = aangepasteFotos.map(({ id, omschrijving, categorie, markeringen, pijlen }) => ({
        id,
        ...(categorie === "DOSSIER" && { omschrijving: omschrijving.trim() }),
        markeringen,
        pijlen,
      }));
      const resultaat = await bewaarAfstapping(afstapping.id, slachtoffer, personen, opmerkingen, aanvulling, fotoWijzigingen, [...verwijderdeFotoIds.current]);
      if (resultaat?.fout) {
        setFout(resultaat.fout);
        if (resultaat.paneel === "documenten") setDocumentenOpen(true);
        else if (resultaat.paneel === "arbeidsauditoraat") document.getElementById("afstapping-arbeidsauditoraat")?.scrollIntoView({ block: "nearest" });
        else setOpenPaneel(resultaat.paneel);
        return;
      }
      if (slachtoffer.rrn !== undefined) {
        setRrnBewaard(Boolean(slachtoffer.rrn));
        setSlachtoffer((huidig) => ({ ...huidig, rrn: undefined }));
      }
      verwijderdeFotoIds.current.clear();
      for (const foto of aangepasteFotos) bewaardeFotoMeta.current.set(foto.id, fotoMetaSleutel(foto));

      const uploads = fotos.filter((foto) => foto.bestand);
      for (const [index, foto] of uploads.entries()) {
        setMelding(`Foto’s opslaan: ${index + 1} / ${uploads.length}`);
        gestarteUploads.current.add(foto.id);
        try {
          await uploadAfstappingFoto(afstapping.id, foto);
        } catch (error) {
          const titel = foto.categorie === "DOSSIER"
            ? `Foto ${dossierfotos.indexOf(foto) + 1}`
            : ARBEIDSMIDDEL_FOTOS[foto.categorie];
          setMelding("");
          setFout(`${titel}: ${error instanceof Error ? error.message : "Upload mislukt."} De eerdere wijzigingen zijn bewaard.`);
          return;
        }
        gestarteUploads.current.delete(foto.id);
        bewaardeFotoMeta.current.set(foto.id, fotoMetaSleutel(foto));
        setFotos((huidig) => huidig.map((item) => item.id === foto.id ? {
          ...item,
          bestand: undefined,
          url: afstappingFotoUrl(afstapping.id, foto.id),
        } : item));
        if (lokaleUrls.current.delete(foto.url)) URL.revokeObjectURL(foto.url);
      }

      if (volgordeGewijzigd.current) {
        let volgordefout: string | undefined;
        try {
          const resultaat = await bewaarAfstappingFotovolgorde(afstapping.id, dossierfotos.map(({ id }) => id));
          volgordefout = resultaat?.fout;
        } catch {
          volgordefout = "Probeer opnieuw op te slaan.";
        }
        if (volgordefout) {
          setMelding("");
          setFout(`De afstapping en foto’s zijn opgeslagen, maar de fotovolgorde niet. ${volgordefout}`);
          return;
        }
        volgordeGewijzigd.current = false;
      }

      setMelding("Afstapping opgeslagen.");
    } catch {
      setFout("De afstapping kon niet worden opgeslagen. Controleer of alle toegevoegde personen een aanspreking, naam en functie hebben, of probeer opnieuw.");
    } finally {
      aanHetOpslaan.current = false;
      setBezig(false);
    }
  }

  return (
    <>
      <fieldset disabled={bezig || exportBezig} className="min-w-0" onChange={(event) => {
        if (event.target instanceof HTMLInputElement && event.target.type === "file") return;
        setMelding("");
        setFout("");
      }}>
      <section className="mt-5 rounded-2xl border border-white bg-white/95 p-5 shadow-[0_14px_45px_rgba(15,23,42,0.07)] sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[0.75fr_repeat(4,minmax(0,1fr))]">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:col-span-2 lg:col-span-1">
            <p className="text-xs font-semibold text-blue-700">Flow</p>
            <p className="mt-1 text-xl font-extrabold text-slate-950">{afstapping.flow}</p>
          </div>
          <Kaart titel="Ondernemingen" subtitel={ondernemingenMetNaam.length ? `${ondernemingenMetNaam.length} toegevoegd` : "Nog niet ingevuld"} kleur="teal" open={openPaneel === "ondernemingen"} gevuld={ondernemingenMetNaam.length > 0} pictogram="▤" onClick={() => wisselPaneel("ondernemingen")} />
          <Kaart titel="Ontmoete personen" subtitel={naamAantal ? `${naamAantal} toegevoegd` : "Nog niet ingevuld"} kleur="blauw" open={openPaneel === "personen"} gevuld={naamAantal > 0} pictogram="♙" onClick={() => wisselPaneel("personen")} />
          <Kaart titel="Slachtoffer" subtitel={slachtofferGevuld ? "Gegevens ingevuld" : "Nog niet ingevuld"} kleur="amber" open={openPaneel === "slachtoffer"} gevuld={slachtofferGevuld} pictogram="✚" onClick={() => wisselPaneel("slachtoffer")} />
          <Kaart titel="Andere opmerkingen" subtitel={opmerkingenGevuld ? `${opmerkingen.filter((opmerking) => opmerking.tekst.trim()).length} toegevoegd` : "Nog niet ingevuld"} kleur="violet" open={openPaneel === "opmerkingen"} gevuld={opmerkingenGevuld} pictogram="◌" onClick={() => wisselPaneel("opmerkingen")} />
        </div>

        <dl className="mt-5 grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-3">
          <div><dt className="text-xs text-slate-500">Onderneming</dt><dd className="mt-1 font-semibold text-slate-900">{afstapping.onderneming}</dd></div>
          <div><dt className="text-xs text-slate-500">Adres</dt><dd className="mt-1 font-semibold text-slate-900">{afstapping.adres}</dd></div>
          <div><dt className="text-xs text-slate-500">Datum</dt><dd className="mt-1 font-semibold text-slate-900">{afstapping.datum}</dd></div>
        </dl>

        {openPaneel === "ondernemingen" && (
          <OndernemingenPaneel
            ondernemingen={aanvulling.ondernemingen}
            gekoppeldeIds={new Set([
              ...personen.map(({ ondernemingId }) => ondernemingId),
              ...aanvulling.ontvangenDocumenten.map(({ ondernemingId }) => ondernemingId),
            ].filter(Boolean))}
            onWijzig={(ondernemingen) => setAanvulling((huidig) => ({ ...huidig, ondernemingen }))}
          />
        )}

        {openPaneel === "personen" && (
          <section className="mt-5 overflow-hidden rounded-xl border border-blue-200 bg-blue-50/70">
            <div className="flex items-center justify-between gap-3 border-b border-blue-200 px-4 py-3">
              <div><h2 className="font-bold text-blue-950">Ontmoete personen</h2><p className="text-sm text-blue-800">Koppel indien nodig een onderneming uit dit dossier.</p></div>
              <button type="button" disabled={personen.length >= 50} onClick={() => setPersonen((huidig) => [...huidig, { id: nieuwId("persoon"), aanspreking: "", naam: "", voornaam: "", achternaam: "", functie: "", ondernemingId: "" }])} className="min-h-10 rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-50">+ Persoon</button>
            </div>
            <div className="space-y-3 p-4">
              {personen.length === 0 && <p className="text-sm text-blue-800">Nog geen personen toegevoegd.</p>}
              {personen.map((persoon, index) => (
                <div key={persoon.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-3 rounded-xl border border-blue-200 bg-white p-3 sm:grid-cols-[auto_repeat(2,minmax(0,1fr))]">
                  <h3 className="col-span-full text-sm font-bold text-slate-900">Persoon {index + 1}</h3>
                  {persoon.naam && !persoon.voornaam && !persoon.achternaam && <p className="col-span-full text-xs text-slate-600">Eerder opgeslagen naam: {persoon.naam}. Vul de twee naamvelden in om die op te splitsen.</p>}
                  <div className="flex flex-col gap-1">
                    {([['HEER', '♂'], ['MEVROUW', '♀']] as const).map(([waarde, symbool]) => (
                      <button key={waarde} type="button" aria-label={waarde === "HEER" ? "De heer" : "Mevrouw"} aria-pressed={persoon.aanspreking === waarde} onClick={() => wijzigPersoon(persoon.id, { aanspreking: waarde })} className={`h-8 w-9 rounded-md border font-bold ${persoon.aanspreking === waarde ? "border-blue-700 bg-blue-700 text-white" : "border-blue-200 bg-blue-50 text-blue-900"}`}>{symbool}</button>
                    ))}
                  </div>
                  <label className="text-sm font-semibold text-slate-700">Voornaam<input value={persoon.voornaam} maxLength={150} onChange={(event) => wijzigPersoon(persoon.id, { voornaam: event.target.value })} className={persoonVeld} /></label>
                  <label className="col-start-2 text-sm font-semibold text-slate-700 sm:col-start-3">Achternaam<input value={persoon.achternaam} maxLength={150} onChange={(event) => wijzigPersoon(persoon.id, { achternaam: event.target.value })} className={persoonVeld} /></label>
                  <label className="col-start-2 text-sm font-semibold text-slate-700">Functie<input value={persoon.functie} maxLength={150} onChange={(event) => wijzigPersoon(persoon.id, { functie: event.target.value })} className={persoonVeld} /></label>
                  <label className="col-start-2 text-sm font-semibold text-slate-700 sm:col-start-3">
                    Onderneming
                    <select value={persoon.ondernemingId} onChange={(event) => wijzigPersoon(persoon.id, { ondernemingId: event.target.value })} className={persoonVeld}>
                      <option value="">Geen onderneming gekoppeld</option>
                      {aanvulling.ondernemingen.filter(({ id, naam }) => naam.trim() || id === persoon.ondernemingId).map(({ id, naam, kbo }) => (
                        <option key={id} value={id}>{naam.trim() || "Onderneming zonder naam"}{kbo ? ` · ${formatteerKboNummer(kbo)}` : ""}</option>
                      ))}
                    </select>
                  </label>
                  <div className="col-span-full flex justify-end">
                    <button type="button" onClick={() => setPersonen((huidig) => huidig.filter((item) => item.id !== persoon.id))} className="min-h-10 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:border-red-300 hover:text-red-700">Verwijderen</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {openPaneel === "slachtoffer" && (
          <section className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:p-5">
            <h2 className="font-bold text-amber-950">Gegevens van het slachtoffer</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-sm font-semibold text-slate-700">Voornaam<input value={slachtoffer.voornaam} maxLength={100} onChange={(event) => setSlachtoffer((huidig) => ({ ...huidig, voornaam: event.target.value }))} className="mt-2 min-h-11 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-normal outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100" /></label>
              <label className="text-sm font-semibold text-slate-700">Naam<input value={slachtoffer.naam} maxLength={100} onChange={(event) => setSlachtoffer((huidig) => ({ ...huidig, naam: event.target.value }))} className="mt-2 min-h-11 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-normal uppercase outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100" /></label>
              <label className="text-sm font-semibold text-slate-700">Datum ongeval<input type="date" value={slachtoffer.ongevalsdatum} onChange={(event) => setSlachtoffer((huidig) => ({ ...huidig, ongevalsdatum: event.target.value }))} className="mt-2 min-h-11 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-normal outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100" /></label>
              <RrnVeld afstappingId={afstapping.id} beschikbaar={rrnOpslagIngeschakeld} bewaard={rrnBewaard} invoer={slachtoffer.rrn} onWijzig={(rrn) => setSlachtoffer((huidig) => ({ ...huidig, rrn }))} />
            </div>
          </section>
        )}

        {openPaneel === "opmerkingen" && (
          <section className="mt-5 overflow-hidden rounded-xl border border-violet-200 bg-violet-50/70">
            <div className="flex items-center justify-between gap-3 border-b border-violet-200 px-4 py-3">
              <div><h2 className="font-bold text-violet-950">Andere opmerkingen</h2><p className="text-sm text-violet-800">Voeg alleen relevante notities toe.</p></div>
              <button type="button" onClick={() => setOpmerkingen((huidig) => [...huidig, { id: nieuwId("opmerking"), tekst: "" }])} className="min-h-10 rounded-lg border border-violet-300 bg-white px-3 py-2 text-sm font-bold text-violet-800 hover:bg-violet-100">+ Opmerking</button>
            </div>
            <div className="space-y-3 p-4">
              {opmerkingen.length === 0 && <p className="text-sm text-violet-800">Nog geen opmerkingen toegevoegd.</p>}
              {opmerkingen.map((opmerking, index) => (
                <div key={opmerking.id} className="rounded-xl border border-violet-200 bg-white p-3">
                  <div className="flex items-center justify-between gap-3"><span className="text-sm font-bold text-slate-700">Opmerking {index + 1}</span><button type="button" onClick={() => setOpmerkingen((huidig) => huidig.filter((item) => item.id !== opmerking.id))} className="text-sm font-semibold text-red-700">Verwijderen</button></div>
                  <textarea value={opmerking.tekst} maxLength={2000} onChange={(event) => setOpmerkingen((huidig) => huidig.map((item) => item.id === opmerking.id ? { ...item, tekst: event.target.value } : item))} rows={4} className="mt-2 w-full resize-y rounded-lg border border-violet-200 px-3 py-2 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100" />
                </div>
              ))}
            </div>
          </section>
        )}
      </section>
      <OntvangenDocumentenPaneel
        open={documentenOpen}
        documenten={aanvulling.ontvangenDocumenten}
        ondernemingen={ondernemingenMetNaam}
        onWissel={() => setDocumentenOpen((huidig) => !huidig)}
        onOpenOndernemingen={() => {
          setOpenPaneel("ondernemingen");
          requestAnimationFrame(() => document.getElementById("betrokken-ondernemingen-titel")?.scrollIntoView({ block: "nearest" }));
        }}
        onWijzig={(ontvangenDocumenten) => {
          setMelding("");
          setFout("");
          setAanvulling((huidig) => ({ ...huidig, ontvangenDocumenten }));
        }}
      />
      <AfstappingDetails
        adres={afstapping.adres}
        aanvulling={aanvulling}
        auditoraatNaamopties={auditoraatNaamopties}
        fotos={fotos}
        kanFotosToevoegen={!bezig && !exportBezig}
        onWijzig={setAanvulling}
        onVoegFotosToe={voegFotosToe}
        onWijzigBijschrift={(id, omschrijving) =>
          setFotos((huidig) => huidig.map((foto) => foto.id === id ? { ...foto, omschrijving } : foto))
        }
        onWijzigMarkeringen={(id, markeringen, pijlen) => {
          setMelding("");
          setFout("");
          setFotos((huidig) => huidig.map((foto) => foto.id === id ? { ...foto, markeringen, pijlen } : foto));
        }}
        onVerwijderFoto={verwijderFoto}
        onVerplaatsFoto={verplaatsFoto}
      />
      </fieldset>

      <div data-afstapping-acties className="sticky bottom-0 z-30 mt-5 border-t border-slate-200 bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(15,23,42,0.08)] backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-3">
          {fout && <p role="alert" className="mr-auto max-w-prose text-sm font-semibold text-red-700">{fout}</p>}
          {melding && !fout && <p role="status" className={`mr-auto text-sm font-semibold ${bezig || exportBezig ? "text-slate-700" : "text-emerald-700"}`}>{melding}</p>}
          <button type="button" onClick={() => void opslaan()} disabled={bezig || exportBezig} className="min-h-11 rounded-xl bg-blue-700 px-4 py-2.5 font-bold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 sm:px-6">
            {bezig ? "Opslaan..." : "Afstapping opslaan"}
          </button>
          <button type="button" onClick={() => void exporteerPdf()} disabled={bezig || exportBezig} className="min-h-11 rounded-xl bg-emerald-700 px-4 py-2.5 font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 sm:px-6">
            {exportBezig ? "PDF maken…" : "PDF 516"}
          </button>
        </div>
      </div>
    </>
  );
}
