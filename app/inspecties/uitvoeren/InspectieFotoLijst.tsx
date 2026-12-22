"use client";

import { useEffect, useId, useRef, useState } from "react";

import { useFotoSlepen } from "@/app/componenten/fotodossier/useFotoSlepen";
import type { InspectieFoto } from "./InspectieUitvoerenClient";

function Miniatuur({ foto }: { foto: InspectieFoto }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const beeld = ref.current;
    if (!beeld) return;
    const lokaal = foto.bestand ? URL.createObjectURL(foto.bestand) : undefined;
    beeld.src = lokaal ?? foto.url ?? "";
    return () => { if (lokaal) URL.revokeObjectURL(lokaal); };
  }, [foto.bestand, foto.url]);
  // eslint-disable-next-line @next/next/no-img-element -- deze foto’s kunnen lokaal zijn of achter de aanmelding staan.
  return <img ref={ref} alt="" draggable={false} className="size-11 shrink-0 rounded-lg bg-slate-100 object-cover" />;
}

export default function InspectieFotoLijst({ fotos, maximum, onToevoegen, onVerplaats, onBewerken, onVerwijder, hulp }: {
  fotos: InspectieFoto[];
  maximum: number;
  onToevoegen: (bestanden: File[]) => void;
  onVerplaats: (id: string, doel: string) => void;
  onBewerken: (foto: InspectieFoto) => void;
  onVerwijder: (id: string) => void;
  hulp?: string;
}) {
  const [sleepActief, setSleepActief] = useState(false);
  const [positieKiezen, setPositieKiezen] = useState<string | null>(null);
  const [melding, setMelding] = useState("");
  const bestandInput = useRef<HTMLInputElement>(null);
  const sleepDiepte = useRef(0);
  const raster = useRef<HTMLOListElement>(null);
  const hulpId = useId();
  const isVol = fotos.length >= maximum;

  function verplaats(id: string, doel: string) {
    const naar = fotos.findIndex((foto) => foto.id === doel);
    if (naar < 0 || id === doel) return;
    onVerplaats(id, doel);
    setMelding(`Foto verplaatst naar positie ${naar + 1}.`);
    setPositieKiezen(null);
  }

  const slepen = useFotoSlepen(raster, verplaats);
  const lijn = slepen.sleepbeeld?.plek;
  const bedieningsknop = "min-h-10 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition";
  return (
    <div className="space-y-2.5">
      <div
        className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-dashed p-2.5 transition ${
          sleepActief && !isVol ? "border-blue-600 bg-blue-50 ring-2 ring-blue-200" : "border-slate-300 bg-white"
        }`}
        onDragEnter={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          sleepDiepte.current++;
          setSleepActief(true);
        }}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = isVol ? "none" : "copy";
        }}
        onDragLeave={() => {
          sleepDiepte.current = Math.max(0, sleepDiepte.current - 1);
          if (!sleepDiepte.current) setSleepActief(false);
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          sleepDiepte.current = 0;
          setSleepActief(false);
          if (!isVol) onToevoegen(Array.from(event.dataTransfer.files));
        }}
      >
        <input ref={bestandInput} type="file" accept="image/*" multiple hidden disabled={isVol}
          onChange={(event) => {
            onToevoegen(Array.from(event.currentTarget.files ?? []));
            event.currentTarget.value = "";
          }} />
        <button type="button" disabled={isVol} aria-describedby={hulpId} onClick={() => bestandInput.current?.click()}
          className={`${bedieningsknop} border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 disabled:opacity-50`}>
          + Foto’s toevoegen
        </button>
        <p id={hulpId} className="text-xs text-slate-600">
          {isVol ? "Maximum bereikt" : sleepActief ? "Laat de foto’s hier los" : "Of sleep foto’s naar dit vak"} · {fotos.length}/{maximum}
        </p>
      </div>
      {fotos.length > 0 && (
        <div className="relative">
          <ol ref={raster} className="space-y-2">
            {fotos.map((foto, index) => (
              <li key={foto.id} data-dossierfoto-id={foto.id}
                className={`rounded-lg border border-slate-200 bg-white p-2 ${slepen.sleepbeeld?.id === foto.id ? "opacity-55" : ""}`}>
                <div className="flex flex-wrap items-center gap-2">
                  {fotos.length > 1 && <button type="button"
                    aria-label={`Verplaats foto ${index + 1}`} title="Sleep of kies een positie"
                    aria-expanded={positieKiezen === foto.id}
                    className="grid size-10 shrink-0 touch-none cursor-grab select-none place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-blue-50"
                    onPointerDown={(event) => slepen.begin(event, foto.id)} onPointerMove={slepen.beweeg}
                    onPointerUp={(event) => slepen.stop(event, true)} onPointerCancel={(event) => slepen.stop(event, false)}
                    onLostPointerCapture={(event) => slepen.stop(event, false)}
                    onClick={(event) => {
                      if (event.detail > 0 && slepen.wasSleepgebaar()) return;
                      setPositieKiezen((huidig) => huidig === foto.id ? null : foto.id);
                    }}>
                    <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="size-4">
                      <circle cx="6" cy="3" r="1.25" /><circle cx="10" cy="3" r="1.25" />
                      <circle cx="6" cy="8" r="1.25" /><circle cx="10" cy="8" r="1.25" />
                      <circle cx="6" cy="13" r="1.25" /><circle cx="10" cy="13" r="1.25" />
                    </svg>
                  </button>}
                  <Miniatuur foto={foto} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-800">Foto {index + 1}</p>
                    <p className="truncate text-xs text-slate-500" title={foto.naam}>{foto.naam}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => onBewerken(foto)} aria-label={`Foto ${index + 1} bewerken: draaien of een pijl tekenen`}
                      className={`${bedieningsknop} border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100`}>
                      Bewerken
                    </button>
                    <button type="button" onClick={() => onVerwijder(foto.id)} aria-label={`Verwijder foto ${index + 1}`}
                      className={`${bedieningsknop} border-transparent text-red-700 hover:bg-red-50`}>
                      Verwijderen
                    </button>
                  </div>
                </div>
                {positieKiezen === foto.id && fotos.length > 1 && (
                  <label className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 text-sm text-slate-700">
                    Naar positie
                    <select className="min-h-10 rounded-lg border border-slate-200 bg-white px-2" value={foto.id} onChange={(event) => verplaats(foto.id, event.target.value)}>
                      {fotos.map((item, rang) => <option key={item.id} value={item.id}>{rang + 1}</option>)}
                    </select>
                  </label>
                )}
              </li>
            ))}
          </ol>
          {lijn && <div aria-hidden="true" className={`pointer-events-none absolute z-10 rounded-full bg-blue-600 ring-2 ring-blue-200 ${lijn.richting === "horizontaal" ? "h-1 -translate-y-1/2" : "w-1 -translate-x-1/2"}`}
            style={{ left: lijn.x, top: lijn.y, ...(lijn.richting === "horizontaal" ? { width: lijn.lengte } : { height: lijn.lengte }) }} />}
        </div>
      )}
      <p role="status" className="sr-only">{melding}</p>
      {hulp && <p className="text-xs leading-relaxed text-slate-500">{hulp}</p>}
    </div>
  );
}
