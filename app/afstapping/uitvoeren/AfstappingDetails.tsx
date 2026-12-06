"use client";

import { useRef, useState } from "react";

import type { AfstappingAanvulling } from "@/app/afstapping/actions";
import { ARBEIDSAUDITORAAT_AFDELINGEN, isArbeidsauditoraatAfdeling, MAX_AUDITORAAT_NAAM } from "@/lib/afstapping-arbeidsauditoraat";
import {
  ARBEIDSMIDDEL_FOTOS,
  MAX_ARBEIDSMIDDEL_VELD,
  MAX_DOSSIERFOTOS,
  MAX_FOTO_OMSCHRIJVING,
  MAX_ONGEVALSOMSCHRIJVING,
  type AfstappingFoto,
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

import AfstappingFotoMarkeren, { AfstappingFotoBeeld } from "./AfstappingFotoMarkeren";
import { useFotoSlepen } from "./useFotoSlepen";

export type FotoConcept = AfstappingFoto & { url: string; bestand?: File };

type Props = {
  adres: string;
  aanvulling: AfstappingAanvulling;
  auditoraatNaamopties: string[];
  fotos: FotoConcept[];
  kanFotosToevoegen: boolean;
  onWijzig: (aanvulling: AfstappingAanvulling) => void;
  onVoegFotosToe: (bestanden: File[], categorie: AfstappingFotoCategorie) => void;
  onWijzigBijschrift: (id: string, omschrijving: string) => void;
  onWijzigMarkeringen: (id: string, markeringen: FotoMarkering[], pijlen: FotoPijl[]) => void;
  onVerwijderFoto: (id: string) => void;
  onVerplaatsFoto: (fotoId: string, doelId: string) => void;
};

const kader = "rounded-2xl border border-white bg-white/95 p-4 shadow-[0_14px_45px_rgba(15,23,42,0.07)] sm:p-6";
const veld = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

function FotoKiezen({ titel, meervoud, onKies }: {
  titel: string;
  meervoud?: boolean;
  onKies: (bestanden: File[]) => void;
}) {
  return (
    <label className="relative inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-50 focus-within:ring-2 focus-within:ring-blue-500">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h4l2-3h6l2 3h4v13H3z" />
        <circle cx="12" cy="13" r="3" />
      </svg>
      {titel}
      <input
        type="file"
        accept="image/*"
        multiple={meervoud}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        onChange={(event) => {
          onKies(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = "";
        }}
      />
    </label>
  );
}

function FotoAfbeelding({ foto, titel, onMarkeren }: { foto: FotoConcept; titel: string; onMarkeren: () => void }) {
  return (
    <button type="button" onClick={onMarkeren} aria-label={`${titel} openen en markeren`} className="relative block w-full rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600">
      <AfstappingFotoBeeld key={foto.url} url={foto.url} titel={titel} markeringen={foto.markeringen} pijlen={foto.pijlen} />
      <span className="pointer-events-none absolute bottom-2 right-2 rounded-md border border-slate-200 bg-white/95 px-2 py-1 text-xs font-bold text-slate-800 shadow-sm">
        A–F · ↗
      </span>
    </button>
  );
}

function VerwijderFoto({ titel, onClick }: { titel: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Verwijder ${titel}`} title={`Verwijder ${titel}`} className="grid min-h-10 min-w-10 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
      </svg>
    </button>
  );
}

export default function AfstappingDetails({ adres, aanvulling, auditoraatNaamopties, fotos, kanFotosToevoegen, onWijzig, onVoegFotosToe, onWijzigBijschrift, onWijzigMarkeringen, onVerwijderFoto, onVerplaatsFoto }: Props) {
  const [andereAuditoraatNaam, setAndereAuditoraatNaam] = useState(false);
  const auditoraat = aanvulling.arbeidsauditoraat;
  const [openNotities, setOpenNotities] = useState<Partial<Record<Omgevingsfactor, boolean>>>({});
  const [teMarkeren, setTeMarkeren] = useState<{ id: string; titel: string } | null>(null);
  const dossierfotos = fotos.filter((foto) => foto.categorie === "DOSSIER");
  const [positieKiezen, setPositieKiezen] = useState<string | null>(null);
  const [volgordemelding, setVolgordemelding] = useState("");
  const rasterRef = useRef<HTMLOListElement>(null);
  const slepen = useFotoSlepen(rasterRef, verplaatsFoto);
  const invoeglijn = slepen.sleepbeeld?.plek;
  const [sleepActief, setSleepActief] = useState(false);
  const sleepDiepte = useRef(0);
  const ruimteVoorFotos = dossierfotos.length < MAX_DOSSIERFOTOS;
  const kanNeerzetten = ruimteVoorFotos && kanFotosToevoegen;
  const fotoInEditor = teMarkeren ? fotos.find(({ id }) => id === teMarkeren.id) : undefined;

  function verplaatsFoto(fotoId: string, doelId: string) {
    if (!kanFotosToevoegen || fotoId === doelId) return;
    const vorige = dossierfotos.findIndex(({ id }) => id === fotoId);
    const volgende = dossierfotos.findIndex(({ id }) => id === doelId);
    if (vorige < 0 || volgende < 0) return;
    onVerplaatsFoto(fotoId, doelId);
    setVolgordemelding(`Foto ${vorige + 1} verplaatst naar positie ${volgende + 1}. Sla de afstapping op om de volgorde te bewaren.`);
  }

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
                  : <FotoKiezen titel={`${titel} kiezen`} onKies={(bestanden) => onVoegFotosToe(bestanden, categorie)} />}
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

      <section
        className={`${kader} transition-shadow ${sleepActief && kanNeerzetten ? "ring-2 ring-blue-500" : ""}`}
        aria-labelledby="fotodossier-titel"
        onDragEnter={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          sleepDiepte.current++;
          setSleepActief(true);
        }}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = kanNeerzetten ? "copy" : "none";
        }}
        onDragLeave={() => {
          sleepDiepte.current = Math.max(0, sleepDiepte.current - 1);
          if (!sleepDiepte.current) setSleepActief(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          sleepDiepte.current = 0;
          setSleepActief(false);
          if (kanFotosToevoegen) onVoegFotosToe(Array.from(event.dataTransfer.files), "DOSSIER");
        }}
      >
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
          <div className="min-w-0">
            <h2 id="fotodossier-titel" className="text-lg font-bold text-slate-950">Fotodossier</h2>
            <p className="mt-1 text-sm text-slate-700">Foto’s genomen door sociaal inspecteur Bart Degroote</p>
            <p className="mt-1 break-words text-sm text-slate-600">Locatie: {adres}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-slate-600">{dossierfotos.length} / {MAX_DOSSIERFOTOS} foto’s</span>
            {ruimteVoorFotos && <FotoKiezen titel="Foto’s toevoegen" meervoud onKies={(bestanden) => onVoegFotosToe(bestanden, "DOSSIER")} />}
          </div>
        </div>
        {ruimteVoorFotos && (
          <div className={`mt-4 flex items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-3 text-center text-sm ${sleepActief && kanNeerzetten ? "border-blue-600 bg-blue-50 font-semibold text-blue-900" : "border-slate-300 text-slate-600"}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 shrink-0">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
            </svg>
            {sleepActief && kanNeerzetten ? "Laat de foto’s hier los" : "Sleep één of meer foto’s naar het fotodossier"}
          </div>
        )}
        {dossierfotos.length > 1 && (
          <p id="fotovolgorde-hulp" className="mt-3 text-xs text-slate-600">Sleep met het handvat. De blauwe lijn toont waar de foto komt. Tik op het handvat om een positie te kiezen.</p>
        )}
        <p role="status" className="sr-only">{volgordemelding}</p>
        {dossierfotos.length > 0 && (
          <div className="relative mt-4">
          <ol ref={rasterRef} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {dossierfotos.map((foto, index) => {
              const titel = `Foto ${index + 1}`;
              const isBron = slepen.sleepbeeld?.id === foto.id;
              return (
                <li key={foto.id} data-dossierfoto-id={foto.id} className={`min-w-0 rounded-xl border p-3 ${isBron
                  ? "border-dashed border-slate-400 bg-slate-50 opacity-70" : "border-slate-200"}`}>
                  <figure>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {dossierfotos.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Verplaats foto ${index + 1}`}
                            aria-describedby="fotovolgorde-hulp"
                            aria-expanded={positieKiezen === foto.id}
                            aria-controls={positieKiezen === foto.id ? `positie-${foto.id}` : undefined}
                            title="Foto verplaatsen"
                            className="grid size-11 shrink-0 touch-none cursor-grab select-none place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600 active:cursor-grabbing"
                            onPointerDown={(event) => {
                              if (kanFotosToevoegen) slepen.begin(event, foto.id);
                            }}
                            onPointerMove={slepen.beweeg}
                            onPointerUp={(event) => slepen.stop(event, true)}
                            onPointerCancel={(event) => slepen.stop(event, false)}
                            onLostPointerCapture={(event) => slepen.stop(event, false)}
                            onClick={(event) => {
                              if (event.detail > 0 && slepen.wasSleepgebaar()) return;
                              setPositieKiezen((huidig) => huidig === foto.id ? null : foto.id);
                            }}
                          >
                            <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="size-4">
                              <circle cx="6" cy="3" r="1.25" /><circle cx="10" cy="3" r="1.25" />
                              <circle cx="6" cy="8" r="1.25" /><circle cx="10" cy="8" r="1.25" />
                              <circle cx="6" cy="13" r="1.25" /><circle cx="10" cy="13" r="1.25" />
                            </svg>
                          </button>
                        )}
                        <span className="text-sm font-bold text-slate-800">{titel}</span>
                      </div>
                      <VerwijderFoto titel={titel} onClick={() => onVerwijderFoto(foto.id)} />
                    </div>
                    {positieKiezen === foto.id && dossierfotos.length > 1 && (
                      <label className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 text-sm text-slate-700">
                        Naar positie
                        <select id={`positie-${foto.id}`} value={foto.id} onChange={(event) => verplaatsFoto(foto.id, event.target.value)} className="min-h-11 rounded-md border-slate-300 text-slate-900">
                          {dossierfotos.map(({ id }, rang) => <option key={id} value={id}>{rang + 1}</option>)}
                        </select>
                      </label>
                    )}
                    <FotoAfbeelding foto={foto} titel={titel} onMarkeren={() => setTeMarkeren({ id: foto.id, titel })} />
                    <figcaption className="mt-2">
                      <textarea
                        id={`foto-bijschrift-${foto.id}`}
                        aria-label={`Omschrijving bij ${titel.toLowerCase()}`}
                        aria-required="true"
                        value={foto.omschrijving}
                        onChange={(event) => onWijzigBijschrift(foto.id, event.target.value)}
                        maxLength={MAX_FOTO_OMSCHRIJVING}
                        rows={2}
                        placeholder="Omschrijving (verplicht)"
                        className={`resize-y text-slate-600 ${veld}`}
                      />
                    </figcaption>
                  </figure>
                </li>
              );
            })}
          </ol>
          {invoeglijn && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute z-10 rounded-full bg-blue-600 ring-2 ring-blue-200 ${invoeglijn.richting === "horizontaal"
                ? "h-1 -translate-y-1/2" : "w-1 -translate-x-1/2"}`}
              style={{
                left: invoeglijn.x,
                top: invoeglijn.y,
                ...(invoeglijn.richting === "horizontaal" ? { width: invoeglijn.lengte } : { height: invoeglijn.lengte }),
              }}
            />
          )}
          </div>
        )}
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
        <AfstappingFotoMarkeren
          key={fotoInEditor.id}
          url={fotoInEditor.url}
          titel={teMarkeren.titel}
          markeringen={fotoInEditor.markeringen}
          pijlen={fotoInEditor.pijlen}
          onSluiten={() => setTeMarkeren(null)}
          onToepassen={(markeringen, pijlen) => {
            onWijzigMarkeringen(fotoInEditor.id, markeringen, pijlen);
            setTeMarkeren(null);
          }}
        />
      )}
    </div>
  );
}
