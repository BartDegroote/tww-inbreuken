"use client";

import {
  ANDERE_HOEDANIGHEDEN,
  isAfstappingKboOptioneel,
  MAX_AFSTAPPING_ONDERNEMINGEN,
  type AfstappingOnderneming,
} from "@/lib/afstapping-ondernemingen";
import { formatteerKboNummer } from "@/lib/kbo-nummer";

type Props = {
  ondernemingen: AfstappingOnderneming[];
  gekoppeldeIds: ReadonlySet<string>;
  onWijzig: (ondernemingen: AfstappingOnderneming[]) => void;
};

const veld = "mt-1.5 min-h-11 w-full rounded-lg border border-teal-200 bg-white px-3 py-2 text-base font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export default function OndernemingenPaneel({ ondernemingen, gekoppeldeIds, onWijzig }: Props) {
  function voegToe() {
    if (ondernemingen.length >= MAX_AFSTAPPING_ONDERNEMINGEN) return;
    onWijzig([...ondernemingen, {
      id: crypto.randomUUID(),
      naam: "",
      kbo: "",
      contactgegevens: "",
      werkgeverSlachtoffer: false,
      andereInspectiedienst: false,
      andereHoedanigheid: "",
    }]);
  }

  function wijzig(id: string, invoer: Partial<AfstappingOnderneming>) {
    onWijzig(ondernemingen.map((item) => item.id === id ? { ...item, ...invoer } : item));
  }

  return (
    <section className="mt-5 overflow-hidden rounded-xl border border-teal-200 bg-teal-50/60" aria-labelledby="betrokken-ondernemingen-titel">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-teal-200 px-4 py-3">
        <h2 id="betrokken-ondernemingen-titel" className="font-bold text-teal-950">Betrokken ondernemingen</h2>
        <button type="button" onClick={voegToe} disabled={ondernemingen.length >= MAX_AFSTAPPING_ONDERNEMINGEN} className="min-h-10 rounded-lg border border-teal-300 bg-white px-3 py-2 text-sm font-bold text-teal-900 hover:bg-teal-100 disabled:opacity-50">
          + Onderneming toevoegen
        </button>
      </header>
      <div className="space-y-3 p-4">
        {ondernemingen.length === 0 && <p className="text-sm text-teal-900">Nog geen ondernemingen toegevoegd.</p>}
        {ondernemingen.map((item, index) => {
          const gekoppeld = gekoppeldeIds.has(item.id);
          const hintId = `onderneming-koppeling-${item.id}`;
          return (
            <section key={item.id} aria-label={`Onderneming ${index + 1}`} className="rounded-xl border border-teal-200 bg-white p-3 sm:p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900">{item.naam.trim() || `Onderneming ${index + 1}`}</h3>
                <button type="button" disabled={gekoppeld} aria-describedby={gekoppeld ? hintId : undefined} onClick={() => onWijzig(ondernemingen.filter(({ id }) => id !== item.id))} className="min-h-10 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:border-red-300 hover:text-red-700 disabled:opacity-50" aria-label={`Verwijder onderneming ${index + 1}`}>
                  Verwijderen
                </button>
              </div>
              {gekoppeld && <p id={hintId} className="mb-3 text-xs text-slate-600">Ontkoppel eerst de personen of documenten die aan deze onderneming gekoppeld zijn.</p>}
              <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <label className="min-w-0 text-sm font-semibold text-slate-700">
                  Naam onderneming
                  <input value={item.naam} onChange={(event) => wijzig(item.id, { naam: event.target.value })} maxLength={200} className={veld} />
                </label>
                <label className="min-w-0 text-sm font-semibold text-slate-700">
                  KBO-nummer {isAfstappingKboOptioneel(item) && <span className="font-normal text-slate-500">(optioneel)</span>}
                  <input value={formatteerKboNummer(item.kbo)} inputMode="numeric" placeholder="0000.000.000" onChange={(event) => wijzig(item.id, { kbo: formatteerKboNummer(event.target.value) })} className={veld} />
                </label>
              </div>
              <fieldset className="mt-3 min-w-0 border-t border-teal-100 pt-2">
                <legend className="pr-2 text-sm font-bold text-slate-800">Hoedanigheid</legend>
                <div className="flex flex-wrap items-center gap-2">
                  <label className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-2.5 text-sm font-semibold ${item.werkgeverSlachtoffer ? "border-teal-300 bg-teal-50 text-teal-950" : "border-slate-200 text-slate-700"}`}>
                    <input type="checkbox" checked={item.werkgeverSlachtoffer} onChange={(event) => wijzig(item.id, { werkgeverSlachtoffer: event.target.checked })} className="h-4 w-4 accent-teal-700" />
                    Werkgever slachtoffer
                  </label>
                  <label className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-2.5 text-sm font-semibold ${item.andereInspectiedienst ? "border-teal-300 bg-teal-50 text-teal-950" : "border-slate-200 text-slate-700"}`}>
                    <input type="checkbox" checked={item.andereInspectiedienst} onChange={(event) => wijzig(item.id, { andereInspectiedienst: event.target.checked })} className="h-4 w-4 accent-teal-700" />
                    Andere inspectiedienst
                  </label>
                  <label className="w-full min-w-0 sm:w-auto">
                    <span className="sr-only">Andere hoedanigheid</span>
                    <select value={item.andereHoedanigheid} onChange={(event) => {
                      const keuze = ANDERE_HOEDANIGHEDEN.find(([code]) => code === event.target.value)?.[0] ?? "";
                      wijzig(item.id, { andereHoedanigheid: keuze });
                    }} className="min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100">
                      <option value="">{item.werkgeverSlachtoffer || item.andereInspectiedienst ? "Geen bijkomende hoedanigheid" : "Kies een andere hoedanigheid"}</option>
                      {ANDERE_HOEDANIGHEDEN.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                    </select>
                  </label>
                </div>
              </fieldset>
              <details className="mt-3 border-t border-teal-100 pt-2">
                <summary className="w-fit cursor-pointer py-1 text-sm font-semibold text-slate-700">
                  Contactgegevens <span className="font-normal text-slate-500">{item.contactgegevens.trim() ? "(ingevuld)" : "(optioneel)"}</span>
                </summary>
                <textarea aria-label="Contactgegevens" rows={2} value={item.contactgegevens} onChange={(event) => wijzig(item.id, { contactgegevens: event.target.value })} maxLength={1000} placeholder="Contactpersoon, telefoon of e-mail" className={veld} />
              </details>
            </section>
          );
        })}
      </div>
    </section>
  );
}
