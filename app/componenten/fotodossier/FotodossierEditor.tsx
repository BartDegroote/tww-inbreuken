"use client";

import { useId, useRef, useState } from "react";

import { bijschriftVeldId, MAX_DOSSIERFOTOS, MAX_FOTO_OMSCHRIJVING, type FotoConcept, type FotoMarkering, type FotoPijl } from "@/lib/afstapping-fotos";
import { FotoAfbeelding, FotoDialoog, FotoDossierHoofding, FotoKiezen, VerwijderFoto } from "./FotoBediening";
import { useFotoSlepen } from "./useFotoSlepen";
import type { FotoRotatie } from "@/lib/foto-rotatie";

export type FotodossierEditorProps = {
  adres: string;
  fotos: FotoConcept[];
  kanFotosToevoegen: boolean;
  onVoegFotosToe: (bestanden: File[]) => void;
  onWijzigBijschrift: (id: string, omschrijving: string) => void;
  onWijzigMarkeringen: (id: string, markeringen: FotoMarkering[], pijlen: FotoPijl[], rotatie: FotoRotatie) => void;
  onVerwijderFoto: (id: string) => void;
  onVerplaatsFoto: (fotoId: string, doelId: string) => void;
  bewaarHint?: string;
};

const veld = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

export default function FotodossierEditor({ adres, fotos: dossierfotos, kanFotosToevoegen, onVoegFotosToe, onWijzigBijschrift, onWijzigMarkeringen, onVerwijderFoto, onVerplaatsFoto, bewaarHint }: FotodossierEditorProps) {
  const hulpId = useId();
  const [teMarkeren, setTeMarkeren] = useState<{ id: string; titel: string } | null>(null);
  const [positieKiezen, setPositieKiezen] = useState<string | null>(null);
  const [volgordemelding, setVolgordemelding] = useState("");
  const rasterRef = useRef<HTMLOListElement>(null);
  const slepen = useFotoSlepen(rasterRef, verplaatsFoto);
  const invoeglijn = slepen.sleepbeeld?.plek;
  const [sleepActief, setSleepActief] = useState(false);
  const sleepDiepte = useRef(0);
  const ruimteVoorFotos = dossierfotos.length < MAX_DOSSIERFOTOS;
  const kanNeerzetten = ruimteVoorFotos && kanFotosToevoegen;
  const fotoInEditor = teMarkeren ? dossierfotos.find(({ id }) => id === teMarkeren.id) : undefined;

  function verplaatsFoto(fotoId: string, doelId: string) {
    if (!kanFotosToevoegen || fotoId === doelId) return;
    const vorige = dossierfotos.findIndex(({ id }) => id === fotoId);
    const volgende = dossierfotos.findIndex(({ id }) => id === doelId);
    if (vorige < 0 || volgende < 0) return;
    onVerplaatsFoto(fotoId, doelId);
    setVolgordemelding(`Foto ${vorige + 1} verplaatst naar positie ${volgende + 1}.${bewaarHint ? ` ${bewaarHint}` : ""}`);
  }

  return (
    <>
      <div
        className={`rounded-lg transition-shadow ${sleepActief && kanNeerzetten ? "ring-2 ring-blue-500" : ""}`}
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
          if (kanFotosToevoegen) onVoegFotosToe(Array.from(event.dataTransfer.files));
        }}
      >
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
          <FotoDossierHoofding adres={adres} />
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-slate-600">{dossierfotos.length} / {MAX_DOSSIERFOTOS} foto’s</span>
            {ruimteVoorFotos && <FotoKiezen titel="Foto’s toevoegen" meervoud onKies={onVoegFotosToe} />}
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
          <p id={hulpId} className="mt-3 text-xs text-slate-600">Sleep met het handvat. De blauwe lijn toont waar de foto komt. Tik op het handvat om een positie te kiezen.</p>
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
                            aria-describedby={hulpId}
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
                        id={bijschriftVeldId(foto.id)}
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
      </div>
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
    </>
  );
}
