"use client";

import { useEffect, useRef, useState } from "react";

import { LEASINGCONTACTEN, maakLeasingMailto } from "@/lib/roken-leasingmail";

export function MailIcoon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5 shrink-0">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="m4 7 8 6 8-6" />
    </svg>
  );
}

function OutlookIcoon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0">
      <rect x="7" y="2.5" width="13" height="16" rx="2" fill="#0078D4" />
      <path d="M13.5 6.5H20v5h-6.5z" fill="#50D9FF" />
      <rect x="6.5" y="9" width="16" height="12.5" rx="2" fill="#28A8EA" />
      <path d="m7.5 10 7 5 7-5" fill="none" stroke="#B6EBFF" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="1.5" y="6.5" width="12.5" height="12.5" rx="2" fill="#005A9E" />
      <ellipse cx="7.75" cy="12.75" rx="2.65" ry="3.15" fill="none" stroke="white" strokeWidth="1.55" />
    </svg>
  );
}

export default function RokenLeasingmail({ mail, onSluit }: {
  mail: { onderwerp: string; tekst: string };
  onSluit: () => void;
}) {
  const dialoog = useRef<HTMLDialogElement>(null);
  const [maatschappij, setMaatschappij] = useState("");
  const contact = LEASINGCONTACTEN.find(({ id }) => id === maatschappij);
  const outlookLink = contact || maatschappij === "anders" ? maakLeasingMailto(contact?.adres ?? "", mail) : null;

  useEffect(() => {
    if (dialoog.current && !dialoog.current.open) dialoog.current.showModal();
  }, []);

  return (
    <dialog ref={dialoog} onClose={onSluit} aria-labelledby="leasingmail-titel"
      className="fixed inset-x-0 bottom-0 m-0 max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white text-slate-950 shadow-[0_28px_80px_rgba(15,23,42,0.28)] backdrop:bg-slate-950/45 sm:inset-0 sm:m-auto sm:max-w-sm sm:rounded-2xl">
      <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3">
        <h2 id="leasingmail-titel" className="text-lg font-black">Leasingmail</h2>
        <button type="button" aria-label="Leasingmail sluiten" onClick={() => dialoog.current?.close()}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-slate-200 text-xl text-slate-600 hover:bg-slate-50 focus-visible:outline-blue-600">×</button>
      </header>

      <div className="space-y-4 px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <label className="block text-sm font-bold text-slate-700">
          Leasingmaatschappij
          <select value={maatschappij} onChange={(event) => setMaatschappij(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-950 focus-visible:outline-blue-600">
            <option value="" disabled>Kies een leasingmaatschappij</option>
            {LEASINGCONTACTEN.map(({ id, naam }) => <option key={id} value={id}>{naam}</option>)}
            <option value="anders">Andere maatschappij</option>
          </select>
        </label>
        <a role="link" href={outlookLink ?? undefined} aria-disabled={!outlookLink}
          className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 focus-visible:outline-blue-600 aria-disabled:cursor-not-allowed aria-disabled:bg-slate-100 aria-disabled:text-slate-500">
          <span className="grid size-7 place-items-center rounded-md bg-white"><OutlookIcoon /></span>
          Openen in Outlook
        </a>
      </div>
    </dialog>
  );
}
