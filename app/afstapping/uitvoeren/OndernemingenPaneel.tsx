"use client";

import {
  ANDERE_HOEDANIGHEDEN,
  formatteerAfstappingKbo,
  MAX_AFSTAPPING_ONDERNEMINGEN,
  type AfstappingOnderneming,
} from "@/lib/afstapping-ondernemingen";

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
      zetelAdres: "",
      kbo: "",
      contactgegevens: "",
      werkgeverSlachtoffer: false,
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
              {gekoppeld && <p id={hintId} className="mb-3 text-xs text-slate-600">Ontkoppel eerst de gekoppelde personen om deze onderneming te verwijderen.</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="min-w-0 text-sm font-semibold text-slate-700">
                  Naam onderneming
                  <input value={item.naam} onChange={(event) => wijzig(item.id, { naam: event.target.value })} maxLength={200} className={veld} />
                </label>
                <label className="min-w-0 text-sm font-semibold text-slate-700">
                  KBO-nummer
                  <input value={item.kbo} inputMode="numeric" placeholder="0000.000.000" onChange={(event) => wijzig(item.id, { kbo: formatteerAfstappingKbo(event.target.value) })} className={veld} />
                </label>
                <label className="min-w-0 text-sm font-semibold text-slate-700">
                  Adres maatschappelijke zetel
                  <textarea rows={2} value={item.zetelAdres} onChange={(event) => wijzig(item.id, { zetelAdres: event.target.value })} maxLength={300} className={veld} />
                </label>
                <label className="min-w-0 text-sm font-semibold text-slate-700">
                  Contactgegevens <span className="font-normal text-slate-500">(optioneel)</span>
                  <textarea rows={2} value={item.contactgegevens} onChange={(event) => wijzig(item.id, { contactgegevens: event.target.value })} maxLength={1000} placeholder="Contactpersoon, telefoon of e-mail" className={veld} />
                </label>
              </div>
              <fieldset className="mt-3 min-w-0 rounded-lg bg-teal-50/60 px-3 pb-3">
                <legend className="px-1 text-sm font-bold text-teal-950">Hoedanigheid</legend>
                <div className="grid gap-2 sm:grid-cols-2 sm:items-end">
                  <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700">
                    <input type="checkbox" checked={item.werkgeverSlachtoffer} onChange={(event) => wijzig(item.id, { werkgeverSlachtoffer: event.target.checked })} className="h-4 w-4 accent-teal-700" />
                    Werkgever slachtoffer
                  </label>
                  <label className="min-w-0 text-sm font-semibold text-slate-700">
                    {item.werkgeverSlachtoffer ? "Bijkomende hoedanigheid" : "Andere hoedanigheid"}
                    <select value={item.andereHoedanigheid} onChange={(event) => {
                      const keuze = ANDERE_HOEDANIGHEDEN.find(([code]) => code === event.target.value)?.[0] ?? "";
                      wijzig(item.id, { andereHoedanigheid: keuze });
                    }} className={veld}>
                      <option value="">Geen</option>
                      {ANDERE_HOEDANIGHEDEN.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                    </select>
                  </label>
                </div>
              </fieldset>
            </section>
          );
        })}
      </div>
    </section>
  );
}
