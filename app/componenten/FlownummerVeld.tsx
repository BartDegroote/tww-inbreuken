"use client";

type Props = {
  label: string;
  jaarId: string;
  nummerId: string;
  jaar: string;
  standaardJaar: string;
  nummer: string;
  onJaar: (jaar: string) => void;
  onNummer: (nummer: string) => void;
  verplicht?: boolean;
  maxVolgnummerLengte?: number;
};

const invoer = "min-h-12 rounded-xl border border-slate-300 px-3 py-3 text-base font-normal text-slate-950 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100";

export default function FlownummerVeld({
  label, jaarId, nummerId, jaar, standaardJaar, nummer, onJaar, onNummer,
  verplicht = false, maxVolgnummerLengte,
}: Props) {
  const jaarNodig = verplicht || !!nummer;
  return (
    <fieldset className="min-w-0">
      <legend className="block text-sm font-medium text-slate-700">
        {label} {!verplicht && <span className="font-normal text-slate-500">(optioneel)</span>}
      </legend>
      <div className="mt-2 flex items-center gap-2">
        <span className="flex min-h-12 items-center rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 font-semibold text-slate-700">02</span>
        <span aria-hidden="true" className="text-slate-500">/</span>
        <input id={jaarId} aria-label="Jaar van het flownummer" type="text" inputMode="numeric"
          placeholder={standaardJaar} maxLength={4} pattern={jaarNodig ? "[0-9]{4}" : undefined}
          title="Geef een jaar van vier cijfers in." value={jaar} required={jaarNodig}
          onChange={(event) => onJaar(event.target.value.replace(/\D/g, "").slice(0, 4))}
          className={`${invoer} w-20 sm:w-24`} />
        <span aria-hidden="true" className="text-slate-500">/</span>
        <input id={nummerId} aria-label="Volgnummer van het flownummer" type="text" inputMode="numeric"
          placeholder="123" pattern="[0-9]+" title="Geef alleen cijfers in."
          value={nummer} required={verplicht} maxLength={maxVolgnummerLengte}
          onChange={(event) => {
            const cijfers = event.target.value.replace(/\D/g, "");
            onNummer(maxVolgnummerLengte === undefined ? cijfers : cijfers.slice(0, maxVolgnummerLengte));
          }}
          className={`${invoer} min-w-0 flex-1`} />
      </div>
      <p className="mt-2 text-sm text-slate-500">
        Het huidige jaar is vooraf ingevuld. Voorbeeld: 02/{standaardJaar}/123
      </p>
    </fieldset>
  );
}
