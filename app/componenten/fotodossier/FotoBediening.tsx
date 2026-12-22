"use client";

import { useState } from "react";

import { FOTODOSSIER_FOTOGRAAF, type FotoConcept, type FotoMarkering, type FotoPijl } from "@/lib/afstapping-fotos";
import type { FotoRotatie } from "@/lib/foto-rotatie";
import FotoMarkeren, { FotoBeeld } from "./FotoMarkeren";

export function FotoKiezen({ titel, meervoud, onKies, slepen = false, uitgeschakeld = false }: {
  titel: string;
  meervoud?: boolean;
  onKies: (bestanden: File[]) => void;
  slepen?: boolean;
  uitgeschakeld?: boolean;
}) {
  const [over, setOver] = useState(false);
  return (
    <label className={`relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-50 focus-within:ring-2 focus-within:ring-blue-500 ${slepen ? "w-full border-dashed" : "w-fit"} ${over ? "ring-2 ring-blue-400" : ""}`}
      onDragOver={slepen ? (event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = uitgeschakeld ? "none" : "copy";
        setOver(!uitgeschakeld);
      } : undefined}
      onDragLeave={slepen ? () => setOver(false) : undefined}
      onDrop={slepen ? (event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setOver(false);
        const bestanden = Array.from(event.dataTransfer.files);
        if (!uitgeschakeld && bestanden.length) onKies(meervoud ? bestanden : bestanden.slice(0, 1));
      } : undefined}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h4l2-3h6l2 3h4v13H3z" />
        <circle cx="12" cy="13" r="3" />
      </svg>
      <span>{over ? "Laat de foto hier los" : titel}
        {slepen && !over && <span className="block text-xs font-normal text-slate-500">of sleep een foto naar dit vak</span>}
      </span>
      <input
        type="file"
        accept="image/*"
        multiple={meervoud}
        disabled={uitgeschakeld}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        onChange={(event) => {
          onKies(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = "";
        }}
      />
    </label>
  );
}

export function FotoAfbeelding({ foto, titel, onMarkeren }: { foto: FotoConcept; titel: string; onMarkeren: () => void }) {
  return (
    <button type="button" onClick={onMarkeren} aria-label={`${titel} bewerken, draaien of markeren`} className="relative block w-full rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600">
      <FotoBeeld key={foto.url} url={foto.url} titel={titel} markeringen={foto.markeringen} pijlen={foto.pijlen} rotatie={foto.rotatie} />
      <span className="pointer-events-none absolute bottom-2 right-2 rounded-md border border-slate-200 bg-white/95 px-2 py-1 text-xs font-bold text-slate-800 shadow-sm">
        ↻ · A–F · ↗
      </span>
    </button>
  );
}

export function VerwijderFoto({ titel, onClick }: { titel: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Verwijder ${titel}`} title={`Verwijder ${titel}`} className="grid min-h-10 min-w-10 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
      </svg>
    </button>
  );
}

export function FotoDialoog({ foto, titel, onSluiten, onToepassen }: {
  foto: FotoConcept;
  titel: string;
  onSluiten: () => void;
  onToepassen: (markeringen: FotoMarkering[], pijlen: FotoPijl[], rotatie: FotoRotatie) => void;
}) {
  return <FotoMarkeren key={foto.id} url={foto.url} titel={titel} markeringen={foto.markeringen} pijlen={foto.pijlen} rotatie={foto.rotatie} onSluiten={onSluiten} onToepassen={onToepassen} />;
}

export function FotoDossierHoofding({ adres }: { adres: string }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-slate-700">Foto’s genomen door {FOTODOSSIER_FOTOGRAAF}</p>
      {adres.trim() ? <p className="mt-1 break-words text-sm text-slate-600">Locatie: {adres}</p> : null}
    </div>
  );
}
