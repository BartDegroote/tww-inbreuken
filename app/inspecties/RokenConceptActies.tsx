"use client";

import { useState, useTransition } from "react";

import { wis105Concept } from "@/app/105-roken/acties";

export default function RokenConceptActies({ conceptId, flow, nummerplaat }: {
  conceptId: string;
  flow: string;
  nummerplaat: string;
}) {
  const [bezig, startTransition] = useTransition();
  const [fout, setFout] = useState("");

  function verwijder() {
    if (bezig || !window.confirm(
      `Het 105-rokenconcept ${flow} voor nummerplaat ${nummerplaat} definitief verwijderen? Het gaat niet naar de prullenmand en kan niet worden hersteld.`,
    )) return;

    setFout("");
    startTransition(async () => {
      try {
        const resultaat = await wis105Concept(conceptId);
        if ("fout" in resultaat) setFout(resultaat.fout);
      } catch {
        setFout("Het 105-concept kon niet worden gewist. Probeer opnieuw.");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={bezig}
        onClick={verwijder}
        className="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50"
      >
        {bezig ? "Bezig met verwijderen…" : "Verwijderen"}
        <span className="sr-only">: 105 - roken, {flow}, {nummerplaat}</span>
      </button>
      {fout && <p role="alert" className="text-sm text-red-700">{fout}</p>}
    </div>
  );
}
