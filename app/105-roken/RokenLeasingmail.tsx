"use client";

import { useEffect, useRef, useState } from "react";

import { LEASINGCONTACTEN, maakLeasingEml, maakLeasingMailto, TWW_CONTACTBRON, TWW_OOST_VLAANDEREN_CC } from "@/lib/roken-leasingmail";

export function MailIcoon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5 shrink-0">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="m4 7 8 6 8-6" />
    </svg>
  );
}

const actieKlasse = "inline-flex min-h-11 items-center justify-center rounded-lg border px-3 py-2 text-sm font-bold focus-visible:outline-blue-600";
const invoerKlasse = "mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-950 focus-visible:outline-blue-600";

export default function RokenLeasingmail({ mail, onSluit }: {
  mail: { onderwerp: string; tekst: string };
  onSluit: () => void;
}) {
  const dialoog = useRef<HTMLDialogElement>(null);
  const [feedback, setFeedback] = useState<{ veld: "onderwerp" | "bericht"; gelukt: boolean }>();
  const [maatschappij, setMaatschappij] = useState("");
  const [ontvanger, setOntvanger] = useState("");

  useEffect(() => {
    if (dialoog.current && !dialoog.current.open) dialoog.current.showModal();
  }, []);

  async function kopieer(veld: "onderwerp" | "bericht", waarde: string) {
    try {
      await navigator.clipboard.writeText(waarde);
      setFeedback({ veld, gelukt: true });
    } catch {
      setFeedback({ veld, gelukt: false });
    }
  }

  const contact = LEASINGCONTACTEN.find(({ id }) => id === maatschappij);
  const mailto = maakLeasingMailto(ontvanger, mail);

  function kiesMaatschappij(id: string) {
    setMaatschappij(id);
    setOntvanger(LEASINGCONTACTEN.find((optie) => optie.id === id)?.adres ?? "");
  }

  function downloadOutlookConcept() {
    const eml = maakLeasingEml(ontvanger, mail);
    if (eml === null) return;
    const url = URL.createObjectURL(new Blob([eml], { type: "message/rfc822" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "105 - Leasingmail.eml";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  return (
    <dialog ref={dialoog} onClose={onSluit} aria-labelledby="leasingmail-titel"
      className="fixed inset-x-0 bottom-0 m-0 max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white text-slate-950 shadow-[0_28px_80px_rgba(15,23,42,0.28)] backdrop:bg-slate-950/45 sm:inset-0 sm:m-auto sm:rounded-2xl">
      <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-5 sm:px-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-700 text-white"><MailIcoon /></span>
          <div>
            <h2 id="leasingmail-titel" className="text-xl font-black">Mail aan de leasingmaatschappij</h2>
            <p className="mt-1 text-sm text-slate-600">Het 105-concept staat onder Inspecties. Er is nog geen mail verstuurd.</p>
          </div>
        </div>
        <button type="button" aria-label="Leasingmail sluiten" onClick={() => dialoog.current?.close()}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-slate-200 text-xl text-slate-600 hover:bg-slate-50 focus-visible:outline-blue-600">×</button>
      </header>

      <div className="space-y-4 p-5 sm:p-6">
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block min-w-0 text-sm font-bold text-slate-700">
              Leasingmaatschappij
              <select value={maatschappij} onChange={(event) => kiesMaatschappij(event.target.value)} className={invoerKlasse}>
                <option value="">Kies een leasingmaatschappij</option>
                {LEASINGCONTACTEN.map(({ id, naam }) => <option key={id} value={id}>{naam}</option>)}
                <option value="anders">Andere maatschappij</option>
              </select>
            </label>
            <label className="block min-w-0 text-sm font-bold text-slate-700">
              Aan
              <input type="email" autoComplete="off" spellCheck={false} maxLength={254} aria-invalid={mailto === null}
                aria-describedby={mailto === null ? "leasingmail-ongeldig-adres" : undefined} value={ontvanger}
                onChange={(event) => setOntvanger(event.target.value)} placeholder="E-mailadres ontvanger" className={invoerKlasse} />
            </label>
          </div>
          <p className="break-words text-sm text-slate-700"><span className="font-bold">Cc:</span> {TWW_OOST_VLAANDEREN_CC} {" "}
            <a href={TWW_CONTACTBRON} target="_blank" rel="noreferrer" className="text-blue-800 underline">Officieel adres</a>
          </p>
          {contact && <p className="text-xs leading-relaxed text-slate-600">
            Dit is een openbaar contactadres. Controleer of het geschikt is voor uw dossier. {" "}
            <a href={contact.bron} target="_blank" rel="noreferrer" className="font-semibold text-blue-800 underline">Bekijk de bron</a>
          </p>}
          {mailto === null && <p id="leasingmail-ongeldig-adres" className="text-sm font-semibold text-red-700">Vul één geldig e-mailadres in.</p>}
        </div>
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="min-w-0 select-text">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Onderwerp</p>
            <p className="break-words text-sm font-semibold">{mail.onderwerp}</p>
          </div>
          <button type="button" onClick={() => void kopieer("onderwerp", mail.onderwerp)} className={`${actieKlasse} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}>
            {feedback?.veld === "onderwerp" && feedback.gelukt ? "Onderwerp gekopieerd" : "Kopieer onderwerp"}
          </button>
        </section>
        <p className="select-text whitespace-pre-wrap rounded-xl border border-slate-200 p-4 text-sm leading-relaxed text-slate-800">{mail.tekst}</p>
        {feedback && !feedback.gelukt && <p role="alert" className="text-sm font-semibold text-red-700">Kopiëren is niet gelukt. Selecteer de tekst en kopieer ze handmatig.</p>}
        {feedback?.gelukt && <p role="status" className="sr-only">{feedback.veld === "onderwerp" ? "Onderwerp" : "Mailtekst"} gekopieerd.</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void kopieer("bericht", mail.tekst)} className={`${actieKlasse} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}>
            {feedback?.veld === "bericht" && feedback.gelukt ? "Mailtekst gekopieerd" : "Kopieer mailtekst"}
          </button>
          <button type="button" disabled={mailto === null} onClick={downloadOutlookConcept} className={`${actieKlasse} border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50`}>
            Download Outlook-concept
          </button>
          {mailto && <a href={mailto} className={`${actieKlasse} border-blue-700 bg-blue-700 text-white hover:bg-blue-800`}>Open in mailprogramma</a>}
        </div>
        <p className="text-xs text-slate-500">Als Outlook het gedownloade .eml-bestand alleen als leesbericht opent, gebruik dan ‘Open in mailprogramma’ met Outlook als standaard mailprogramma.</p>
      </div>
    </dialog>
  );
}
