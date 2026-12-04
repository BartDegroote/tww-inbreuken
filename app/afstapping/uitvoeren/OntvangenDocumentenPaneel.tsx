"use client";

import { MAX_AFSTAPPING_DOCUMENTEN, MAX_DOCUMENTNAAM, type AfstappingDocument } from "@/lib/afstapping-documenten";
import type { AfstappingOnderneming } from "@/lib/afstapping-ondernemingen";
import { formatteerKboNummer } from "@/lib/kbo-nummer";

type Props = {
  open: boolean;
  documenten: AfstappingDocument[];
  ondernemingen: AfstappingOnderneming[];
  onWissel: () => void;
  onOpenOndernemingen: () => void;
  onWijzig: (documenten: AfstappingDocument[]) => void;
};

const veld = "mt-1.5 min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

export default function OntvangenDocumentenPaneel({ open, documenten, ondernemingen, onWissel, onOpenOndernemingen, onWijzig }: Props) {
  const aantal = documenten.filter(({ naam, ondernemingId }) => naam.trim() && ondernemingId).length;

  function voegToe() {
    if (documenten.length >= MAX_AFSTAPPING_DOCUMENTEN || !ondernemingen.length) return;
    const id = crypto.randomUUID();
    onWijzig([...documenten, { id, naam: "", ondernemingId: "" }]);
    requestAnimationFrame(() => document.getElementById(`documentnaam-${id}`)?.focus());
  }

  function wijzig(id: string, wijziging: Partial<AfstappingDocument>) {
    onWijzig(documenten.map((item) => item.id === id ? { ...item, ...wijziging } : item));
  }

  return (
    <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="ontvangen-documenten-titel">
      <h2 id="ontvangen-documenten-titel">
        <button type="button" aria-expanded={open} aria-controls="ontvangen-documenten-inhoud" onClick={onWissel}
          className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-bold text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-5 shrink-0 text-blue-700">
            <path strokeLinecap="round" strokeLinejoin="round" d="M7 3h7l4 4v14H7zM14 3v5h4M10 12h5m-5 4h5" />
          </svg>
          <span className="flex-1">Ontvangen documenten ter plaatse</span>
          {aantal > 0 && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-800">{aantal}</span>}
          <span aria-hidden="true" className={open ? "rotate-180 text-slate-500" : "text-slate-500"}>⌄</span>
        </button>
      </h2>
      <div id="ontvangen-documenten-inhoud" hidden={!open} className="space-y-3 border-t border-slate-200 bg-slate-50/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-700">Noteer de naam en de afzender. De bestanden zelf worden niet toegevoegd.</p>
          {ondernemingen.length > 0 ? (
            <button type="button" onClick={voegToe} disabled={documenten.length >= MAX_AFSTAPPING_DOCUMENTEN} className="min-h-11 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-50 disabled:opacity-50">
              + Document toevoegen
            </button>
          ) : (
            <button type="button" onClick={onOpenOndernemingen} className="min-h-11 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-50">
              Eerst een onderneming toevoegen
            </button>
          )}
        </div>
        {documenten.map(({ id, naam, ondernemingId }, index) => (
          <div key={id} className="grid items-end gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
            <label className="min-w-0 text-sm font-semibold text-slate-700">
              Documentnaam
              <input id={`documentnaam-${id}`} value={naam} maxLength={MAX_DOCUMENTNAAM} placeholder="Bijv. keuringsverslag"
                onChange={(event) => wijzig(id, {
                  naam: event.target.value,
                  ...(!naam && !ondernemingId && ondernemingen.length === 1 && { ondernemingId: ondernemingen[0].id }),
                })} className={veld} />
            </label>
            <label className="min-w-0 text-sm font-semibold text-slate-700">
              Ontvangen van
              <select value={ondernemingId} onChange={(event) => wijzig(id, { ondernemingId: event.target.value })} className={veld}>
                <option value="">Kies een onderneming</option>
                {ondernemingId && !ondernemingen.some(({ id: optie }) => optie === ondernemingId) && (
                  <option value={ondernemingId} disabled>Onderneming niet beschikbaar</option>
                )}
                {ondernemingen.map(({ id: optie, naam: bedrijfsnaam, kbo }) => (
                  <option key={optie} value={optie}>{bedrijfsnaam}{kbo ? ` · ${formatteerKboNummer(kbo)}` : ""}</option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => onWijzig(documenten.filter((item) => item.id !== id))}
              aria-label={`Verwijder document ${index + 1}`}
              className="grid size-11 shrink-0 place-items-center justify-self-end rounded-lg border border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
