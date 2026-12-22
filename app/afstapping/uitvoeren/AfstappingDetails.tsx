"use client";

import { useState } from "react";

import type { AfstappingAanvulling } from "@/app/afstapping/actions";
import { ARBEIDSAUDITORAAT_AFDELINGEN, isArbeidsauditoraatAfdeling, MAX_AUDITORAAT_NAAM } from "@/lib/afstapping-arbeidsauditoraat";
import {
  ARBEIDSMIDDEL_FOTOS,
  MAX_ARBEIDSMIDDEL_VELD,
  MAX_ONGEVALSOMSCHRIJVING,
  type FotoConcept,
  type AfstappingFotoCategorie,
  type ArbeidsmiddelFotoCategorie,
  type FotoMarkering,
  type FotoPijl,
} from "@/lib/afstapping-fotos";
import {
  MAX_OMGEVINGSNOTITIE,
  OMGEVINGSFACTOREN,
  type Omgevingsfactor,
} from "@/lib/afstapping-omgeving";

import FotodossierEditor from "@/app/componenten/fotodossier/FotodossierEditor";
import type { FotoRotatie } from "@/lib/foto-rotatie";
import { FotoAfbeelding, FotoDialoog, FotoKiezen, VerwijderFoto } from "@/app/componenten/fotodossier/FotoBediening";

type Props = {
  adres: string;
  aanvulling: AfstappingAanvulling;
  auditoraatNaamopties: string[];
  fotos: FotoConcept[];
  kanFotosToevoegen: boolean;
  onWijzig: (aanvulling: AfstappingAanvulling) => void;
  onVoegFotosToe: (bestanden: File[], categorie: AfstappingFotoCategorie) => void;
  onWijzigBijschrift: (id: string, omschrijving: string) => void;
  onWijzigMarkeringen: (id: string, markeringen: FotoMarkering[], pijlen: FotoPijl[], rotatie: FotoRotatie) => void;
  onVerwijderFoto: (id: string) => void;
  onVerplaatsFoto: (fotoId: string, doelId: string) => void;
};

const kader = "rounded-2xl border border-white bg-white/95 p-4 shadow-[0_14px_45px_rgba(15,23,42,0.07)] sm:p-6";
const veld = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

export default function AfstappingDetails({ adres, aanvulling, auditoraatNaamopties, fotos, kanFotosToevoegen, onWijzig, onVoegFotosToe, onWijzigBijschrift, onWijzigMarkeringen, onVerwijderFoto, onVerplaatsFoto }: Props) {
  const [andereAuditoraatNaam, setAndereAuditoraatNaam] = useState(false);
  const auditoraat = aanvulling.arbeidsauditoraat;
  const [openNotities, setOpenNotities] = useState<Partial<Record<Omgevingsfactor, boolean>>>({});
  const [teMarkeren, setTeMarkeren] = useState<{ id: string; titel: string } | null>(null);
  const dossierfotos = fotos.filter((foto) => foto.categorie === "DOSSIER");
  const fotoInEditor = teMarkeren ? fotos.find(({ id }) => id === teMarkeren.id) : undefined;

  function wijzigCheck(sleutel: Omgevingsfactor, wijziging: { gecontroleerd?: boolean; notitie?: string }) {
    onWijzig({
      ...aanvulling,
      omgevingscheck: {
        ...aanvulling.omgevingscheck,
        [sleutel]: { gecontroleerd: false, notitie: "", ...aanvulling.omgevingscheck[sleutel], ...wijziging },
      },
    });
  }

  return (
    <div className="mt-5 space-y-5">
      <section className={kader} aria-labelledby="ongevalsomschrijving-label">
        <h2 className="text-lg font-bold text-slate-950">
          <label id="ongevalsomschrijving-label" htmlFor="ongevalsomschrijving">Verslag afstapping</label>
        </h2>
        <textarea id="ongevalsomschrijving" rows={9} value={aanvulling.ongevalsomschrijving} maxLength={MAX_ONGEVALSOMSCHRIJVING} onChange={(event) => onWijzig({ ...aanvulling, ongevalsomschrijving: event.target.value })} className={`mt-3 resize-y ${veld}`} />
      </section>

      <section className={kader} aria-labelledby="arbeidsmiddel-titel">
        <h2 id="arbeidsmiddel-titel" className="text-lg font-bold text-slate-950">Eventueel betrokken arbeidsmiddel</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-slate-700">
            Merk en type
            <input maxLength={MAX_ARBEIDSMIDDEL_VELD} value={aanvulling.merkType} onChange={(event) => onWijzig({ ...aanvulling, merkType: event.target.value })} className={`mt-2 font-normal ${veld}`} />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Serienummer
            <input maxLength={MAX_ARBEIDSMIDDEL_VELD} value={aanvulling.serienummer} onChange={(event) => onWijzig({ ...aanvulling, serienummer: event.target.value })} className={`mt-2 font-normal ${veld}`} />
          </label>

          {(Object.keys(ARBEIDSMIDDEL_FOTOS) as ArbeidsmiddelFotoCategorie[]).map((categorie) => {
            const titel = ARBEIDSMIDDEL_FOTOS[categorie];
            const foto = fotos.find((item) => item.categorie === categorie);
            return (
              <div key={categorie} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="mb-2 flex min-h-10 items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-800">{titel}</h3>
                  {foto && <VerwijderFoto titel={titel} onClick={() => onVerwijderFoto(foto.id)} />}
                </div>
                {foto
                  ? <FotoAfbeelding foto={foto} titel={titel} onMarkeren={() => setTeMarkeren({ id: foto.id, titel })} />
                  : <FotoKiezen titel={`${titel} kiezen`} slepen uitgeschakeld={!kanFotosToevoegen} onKies={(bestanden) => onVoegFotosToe(bestanden, categorie)} />}
              </div>
            );
          })}
        </div>
      </section>

      <section className={kader} aria-labelledby="omgeving-titel">
        <h2 id="omgeving-titel" className="text-lg font-bold text-slate-950">Omgevingsfactoren</h2>
        <p className="mt-1 text-sm text-slate-600">Vink aan wat je hebt gecontroleerd.</p>
        <ul className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200">
          {OMGEVINGSFACTOREN.map(([sleutel, titel]) => {
            const punt = aanvulling.omgevingscheck[sleutel];
            const notitieOpen = openNotities[sleutel] ?? false;
            const notitieId = `omgeving-notitie-${sleutel}`;
            return (
              <li key={sleutel} className="px-3 py-1">
                <div className="flex items-center justify-between gap-3">
                  <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-sm font-semibold text-slate-800">
                    <input type="checkbox" checked={punt?.gecontroleerd ?? false} onChange={(event) => wijzigCheck(sleutel, { gecontroleerd: event.target.checked })} className="h-4 w-4 shrink-0 accent-blue-700" />
                    {titel}
                  </label>
                  <button type="button" aria-expanded={notitieOpen} aria-controls={notitieId} aria-label={`Notitie bij ${titel.toLowerCase()}${punt?.notitie.trim() ? " (ingevuld)" : ""}`} title="Notitie" onClick={() => setOpenNotities((huidig) => ({ ...huidig, [sleutel]: !notitieOpen }))} className={`relative grid min-h-10 min-w-10 place-items-center rounded-lg border focus-visible:outline-2 focus-visible:outline-blue-600 ${notitieOpen || punt?.notitie.trim() ? "border-blue-200 bg-blue-50 text-blue-700" : "border-transparent text-slate-500 hover:bg-slate-100"}`}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m15 5 4 4M5 19l4-1L20 7a2.8 2.8 0 0 0-4-4L5 14z" />
                    </svg>
                    {punt?.notitie.trim() && <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-blue-700" />}
                  </button>
                </div>
                <div id={notitieId} hidden={!notitieOpen} className="pb-2">
                  <textarea rows={2} aria-label={`Notitie bij ${titel.toLowerCase()}`} value={punt?.notitie ?? ""} maxLength={MAX_OMGEVINGSNOTITIE} onChange={(event) => wijzigCheck(sleutel, { notitie: event.target.value })} className={veld} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={kader} aria-labelledby="fotodossier-titel">
        <h2 id="fotodossier-titel" className="text-lg font-bold text-slate-950">Fotodossier</h2>
        <div className="mt-3">
        <FotodossierEditor adres={adres} fotos={dossierfotos} kanFotosToevoegen={kanFotosToevoegen}
          onVoegFotosToe={(bestanden) => onVoegFotosToe(bestanden, "DOSSIER")} onWijzigBijschrift={onWijzigBijschrift}
          onWijzigMarkeringen={onWijzigMarkeringen} onVerwijderFoto={onVerwijderFoto} onVerplaatsFoto={onVerplaatsFoto}
          bewaarHint="Sla de afstapping op om de volgorde te bewaren."
        />
        </div>
      </section>

      <section id="afstapping-arbeidsauditoraat" className={kader} aria-labelledby="arbeidsauditoraat-titel">
        <h2 id="arbeidsauditoraat-titel" className="text-lg font-bold text-slate-950">Arbeidsauditoraat</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="block min-w-0 text-sm font-semibold text-slate-700">
            Afdeling
            <select className={`mt-1.5 ${veld}`} value={auditoraat.afdeling} onChange={(event) => {
              const keuze = event.target.value;
              onWijzig({ ...aanvulling, arbeidsauditoraat: { ...auditoraat, afdeling: isArbeidsauditoraatAfdeling(keuze) ? keuze : "" } });
            }}>
              <option value="">Kies een afdeling</option>
              {ARBEIDSAUDITORAAT_AFDELINGEN.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
          <div className="min-w-0">
            <label className="block text-sm font-semibold text-slate-700">
              Naam
              <select className={`mt-1.5 ${veld}`} value={andereAuditoraatNaam ? "anders" : auditoraat.naam ? `naam:${auditoraat.naam}` : ""} onChange={(event) => {
                const keuze = event.target.value;
                setAndereAuditoraatNaam(keuze === "anders");
                onWijzig({ ...aanvulling, arbeidsauditoraat: { ...auditoraat, naam: keuze.startsWith("naam:") ? keuze.slice(5) : "" } });
              }}>
                <option value="">Kies een naam</option>
                {auditoraatNaamopties.map((naam) => <option key={naam} value={`naam:${naam}`}>{naam}</option>)}
                {!andereAuditoraatNaam && auditoraat.naam && !auditoraatNaamopties.includes(auditoraat.naam)
                  ? <option value={`naam:${auditoraat.naam}`}>{auditoraat.naam}</option> : null}
                <option value="anders">Andere naam invoeren…</option>
              </select>
            </label>
            {andereAuditoraatNaam ? (
              <label className="mt-2 block text-sm font-semibold text-slate-700">
                Nieuwe naam
                <input className={`mt-1.5 ${veld}`} maxLength={MAX_AUDITORAAT_NAAM} value={auditoraat.naam} onChange={(event) =>
                  onWijzig({ ...aanvulling, arbeidsauditoraat: { ...auditoraat, naam: event.target.value } })
                } />
              </label>
            ) : null}
          </div>
        </div>
      </section>

      <section className={kader} aria-labelledby="acties-titel">
        <h2 id="acties-titel" className="text-lg font-bold text-slate-950">Acties</h2>
        <label className="mt-3 flex min-h-11 items-start gap-3 rounded-xl border border-slate-200 px-3 py-3 text-sm font-medium leading-6 text-slate-800">
          <input type="checkbox" checked={aanvulling.werkgeverGeinformeerd} onChange={(event) => onWijzig({ ...aanvulling, werkgeverGeinformeerd: event.target.checked })} className="mt-1 h-4 w-4 shrink-0 accent-blue-700" />
          Werkgever informeren over de verplichting om een omstandig verslag te bezorgen en over wie het moet opmaken.
        </label>
      </section>
      {fotoInEditor && teMarkeren && (
        <FotoDialoog
          foto={fotoInEditor}
          titel={teMarkeren.titel}
          onSluiten={() => setTeMarkeren(null)}
          onToepassen={(markeringen, pijlen, rotatie) => {
            onWijzigMarkeringen(fotoInEditor.id, markeringen, pijlen, rotatie);
            setTeMarkeren(null);
          }}
        />
      )}
    </div>
  );
}
