"use client";

import { useRef, useState, useTransition } from "react";

import { wijzigAfstappingPrullenmand } from "@/app/afstapping/actions";
import type { PrullenmandOpdracht } from "@/lib/afstapping-prullenmand";

const knop = "inline-flex min-h-11 items-center justify-center rounded-xl border px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-55";
const neutraal = `${knop} border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;
const verwijderen = `${knop} border-red-200 bg-white text-red-800 hover:bg-red-50`;

export default function AfstappingPrullenmandActies({ afstappingId, flow, verwijderdOp, dossierType = "Afstapping" }: {
  afstappingId: string;
  flow: string;
  verwijderdOp: string | null;
  dossierType?: "Afstapping" | "Fotodossier";
}) {
  const [bezig, start] = useTransition();
  const [bevestigen, setBevestigen] = useState(false);
  const [fout, setFout] = useState("");
  const eersteBevestiging = useRef<HTMLButtonElement>(null);
  const annuleerKnop = useRef<HTMLButtonElement>(null);

  function uitvoer(opdracht: PrullenmandOpdracht) {
    if (bezig) return;
    setFout("");
    start(async () => {
      try {
        const { gelukt } = await wijzigAfstappingPrullenmand(afstappingId, opdracht);
        if (!gelukt) setFout("Dit dossier is intussen gewijzigd of niet meer beschikbaar. Vernieuw de lijst.");
      } catch {
        setFout("De wijziging is niet gelukt. Probeer opnieuw.");
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      {verwijderdOp === null ? (
        <button type="button" className={verwijderen} disabled={bezig} onClick={() => {
          const waarschuwing = dossierType === "Afstapping"
            ? " Een ingevuld rijksregisternummer wordt meteen gewist en komt bij terugzetten niet terug."
            : "";
          if (window.confirm(`${dossierType} ${flow} naar de prullenmand verplaatsen?${waarschuwing}`)) {
            uitvoer({ soort: "verplaats" });
          }
        }}>
          {bezig ? "Verwijderen…" : "Verwijderen"}
          <span className="sr-only">: {dossierType} {flow}</span>
        </button>
      ) : bevestigen ? (
        <div className="max-w-sm rounded-xl border border-red-200 bg-red-50 p-3" aria-labelledby={`wis-${afstappingId}`}>
          <p id={`wis-${afstappingId}`} className="text-sm font-bold text-red-950">{dossierType} {flow} definitief verwijderen?</p>
          <p className="mt-1 text-sm text-red-900">Je kunt dit dossier en de foto’s{dossierType === "Afstapping" ? " en documentregistraties" : ""} daarna niet terugzetten via de app.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" ref={annuleerKnop} className={neutraal} disabled={bezig} onClick={() => {
              setBevestigen(false);
              setFout("");
              requestAnimationFrame(() => eersteBevestiging.current?.focus());
            }}>Annuleren</button>
            <button type="button" className={`${knop} border-red-700 bg-red-700 text-white hover:bg-red-800`} disabled={bezig}
              onClick={() => uitvoer({ soort: "wis", verwijderdOp })}>
              {bezig ? "Verwijderen…" : "Definitief verwijderen"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={neutraal} disabled={bezig} onClick={() => uitvoer({ soort: "herstel", verwijderdOp })}>
            {bezig ? "Terugzetten…" : "Terugzetten"}
          </button>
          <button type="button" ref={eersteBevestiging} className={verwijderen} disabled={bezig} onClick={() => {
            setBevestigen(true);
            setFout("");
            requestAnimationFrame(() => annuleerKnop.current?.focus());
          }}>Definitief verwijderen…</button>
        </div>
      )}
      {fout && <p role="alert" className="max-w-sm text-sm font-semibold text-red-800">{fout}</p>}
    </div>
  );
}
