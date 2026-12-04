"use client";

import { useState } from "react";

import { toonSlachtofferRrn } from "@/app/afstapping/actions";
import { formatteerRrn } from "@/lib/rijksregisternummer";

type Props = {
  afstappingId: string;
  beschikbaar: boolean;
  bewaard: boolean;
  invoer: string | undefined;
  onWijzig: (waarde: string) => void;
};

function cursorNaCijfers(waarde: string, aantal: number) {
  let positie = 0;
  while (positie < waarde.length && aantal > 0) {
    if (/[0-9]/.test(waarde[positie])) aantal--;
    positie++;
  }
  return positie;
}

export default function RrnVeld({ afstappingId, beschikbaar, bewaard, invoer, onWijzig }: Props) {
  const [getoondNummer, setGetoondNummer] = useState<string>();
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");

  async function wisselWeergave() {
    if (getoondNummer !== undefined) {
      setGetoondNummer(undefined);
      return;
    }
    setBezig(true);
    setFout("");
    try {
      const antwoord = await toonSlachtofferRrn(afstappingId);
      if ("fout" in antwoord) setFout(antwoord.fout);
      else setGetoondNummer(antwoord.rrn);
    } catch {
      setFout("Het bewaarde rijksregisternummer kan niet worden geopend.");
    } finally {
      setBezig(false);
    }
  }

  const verborgen = bewaard && invoer === undefined && getoondNummer === undefined;

  return (
    <div className="min-w-0">
      <label htmlFor="slachtoffer-rrn" className="text-sm font-semibold text-slate-700">
        Rijksregisternummer (RRN)
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="slachtoffer-rrn"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          disabled={!beschikbaar}
          aria-describedby="slachtoffer-rrn-hint"
          value={invoer ?? getoondNummer ?? ""}
          readOnly={verborgen || bezig}
          placeholder={verborgen ? "••.••.••-•••.••" : "JJ.MM.DD-XXX.CC"}
          onChange={(event) => {
            const veld = event.currentTarget;
            const positie = veld.selectionStart ?? veld.value.length;
            const aantalCijfers = veld.value.slice(0, positie).replace(/[^0-9]/g, "").length;
            const opgemaakt = formatteerRrn(veld.value);
            onWijzig(opgemaakt);
            setGetoondNummer(undefined);
            setFout("");
            requestAnimationFrame(() => {
              if (document.activeElement !== veld || veld.value !== opgemaakt) return;
              const nieuwePositie = cursorNaCijfers(opgemaakt, aantalCijfers);
              veld.setSelectionRange(nieuwePositie, nieuwePositie);
            });
          }}
          className="min-h-11 w-full min-w-0 rounded-lg border border-amber-300 bg-white px-3 py-2 text-base outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100 disabled:cursor-not-allowed disabled:bg-amber-50/60"
        />
        {beschikbaar && bewaard && invoer === undefined && (
          <button type="button" disabled={bezig} onClick={() => void wisselWeergave()} className="shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 text-sm font-semibold text-amber-950 hover:bg-amber-100">
            {getoondNummer === undefined ? "Tonen" : "Verbergen"}
          </button>
        )}
      </div>
      <p id="slachtoffer-rrn-hint" className="mt-1 text-xs text-slate-600">
        {!beschikbaar ? "Beveiligde RRN-opslag is nog niet ingesteld." : bewaard && invoer === "" ? "Wordt gewist bij opslaan." : "Optioneel · 11 cijfers"}
      </p>
      {fout && <p role="alert" className="mt-1 text-sm text-red-700">{fout}</p>}
    </div>
  );
}
