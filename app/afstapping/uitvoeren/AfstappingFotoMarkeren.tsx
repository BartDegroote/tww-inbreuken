"use client";

import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type PointerEvent } from "react";

import { FOTO_LETTERS, isFotoLetter, type FotoLetter, type FotoMarkering } from "@/lib/afstapping-fotos";

type Afmeting = { breedte: number; hoogte: number };
type Props = {
  url: string;
  titel: string;
  markeringen: FotoMarkering[];
};

function markerGrootte({ breedte, hoogte }: Afmeting) {
  return Math.min(breedte, hoogte) * 0.075;
}

function houdBinnenFoto(x: number, y: number, afmeting: Afmeting) {
  const halveMarker = markerGrootte(afmeting) * 0.55;
  const margeX = halveMarker / afmeting.breedte;
  const margeY = halveMarker / afmeting.hoogte;
  return {
    x: Math.max(margeX, Math.min(1 - margeX, x)),
    y: Math.max(margeY, Math.min(1 - margeY, y)),
  };
}

type SvgInteractie = Pick<ComponentProps<"svg">, "onPointerDown" | "onPointerMove" | "onLostPointerCapture" | "onKeyDown">;

export function AfstappingFotoBeeld({ url, titel, markeringen, editor }: Props & {
  editor?: { geselecteerd: FotoLetter | null; interactie: SvgInteractie };
}) {
  const [afmeting, setAfmeting] = useState<Afmeting | null>(null);

  return (
    <span className={`relative block w-full overflow-hidden rounded-lg bg-slate-100 ${editor ? "h-[min(54dvh,34rem)]" : "aspect-[4/3]"}`}>
      {/* Private foto's vereisen de sessiecookie en blijven buiten de afbeeldingscache. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={titel}
        loading={editor ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        onLoad={({ currentTarget: foto }) => setAfmeting({ breedte: foto.naturalWidth, hoogte: foto.naturalHeight })}
        className="absolute inset-0 h-full w-full object-contain"
      />
      {afmeting && (editor || markeringen.length > 0) && (
        <svg
          viewBox={`0 0 ${afmeting.breedte} ${afmeting.hoogte}`}
          preserveAspectRatio="xMidYMid meet"
          className={`absolute inset-0 h-full w-full ${editor ? "touch-none select-none focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-600" : "pointer-events-none"} ${editor?.geselecteerd ? "cursor-crosshair" : ""}`}
          aria-hidden={editor ? undefined : true}
          aria-label={editor ? "Foto om markeringen op te plaatsen" : undefined}
          role={editor ? "group" : undefined}
          tabIndex={editor ? 0 : undefined}
          {...editor?.interactie}
        >
          {markeringen.map((markering) => {
            const grootte = markerGrootte(afmeting);
            const { x, y } = houdBinnenFoto(markering.x, markering.y, afmeting);
            return (
              <g key={markering.letter} data-letter={markering.letter} transform={`translate(${x * afmeting.breedte} ${y * afmeting.hoogte})`} className={editor ? "cursor-grab active:cursor-grabbing" : undefined}>
                <rect x={-grootte / 2} y={-grootte / 2} width={grootte} height={grootte} rx={grootte * 0.12} fill={editor?.geselecteerd === markering.letter ? "#fff08d" : "#ffdf63"} stroke="#172033" strokeWidth={grootte * 0.09} />
                <text x="0" y="0" textAnchor="middle" dominantBaseline="central" fill="#172033" fontFamily="system-ui, sans-serif" fontSize={grootte * 0.65} fontWeight="800">{markering.letter}</text>
              </g>
            );
          })}
        </svg>
      )}
    </span>
  );
}

function afmetingen(svg: SVGSVGElement): Afmeting {
  const { width, height } = svg.viewBox.baseVal;
  return { breedte: width, hoogte: height };
}

export default function AfstappingFotoMarkeren({ url, titel, markeringen, onToepassen, onSluiten }: Props & {
  onToepassen: (markeringen: FotoMarkering[]) => void;
  onSluiten: () => void;
}) {
  const [concept, setConcept] = useState(markeringen);
  const [geselecteerd, setGeselecteerd] = useState<FotoLetter | null>(null);
  const dialoog = useRef<HTMLDialogElement>(null);
  const slepen = useRef<{ letter: FotoLetter; pointerId: number } | null>(null);

  useEffect(() => {
    const element = dialoog.current;
    if (!element) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  function plaats(letter: FotoLetter, x: number, y: number, afmeting: Afmeting) {
    const punt = houdBinnenFoto(x, y, afmeting);
    setConcept((huidig) => [...huidig.filter((marker) => marker.letter !== letter), { letter, ...punt }]);
  }

  function positie(event: PointerEvent<SVGSVGElement>) {
    const svg = event.currentTarget;
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    const punt = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const afmeting = afmetingen(svg);
    return { afmeting, x: punt.x / afmeting.breedte, y: punt.y / afmeting.hoogte };
  }

  function startSlepen(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    const aangeduid = (event.target as Element).closest("[data-letter]")?.getAttribute("data-letter");
    const aangeklikteLetter = isFotoLetter(aangeduid) ? aangeduid : null;
    const letter = aangeklikteLetter ?? geselecteerd;
    const beeldpunt = positie(event);
    if (!letter || !beeldpunt || beeldpunt.x < 0 || beeldpunt.x > 1 || beeldpunt.y < 0 || beeldpunt.y > 1) return;
    event.preventDefault();
    slepen.current = { letter, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    setGeselecteerd(letter);
    if (!aangeklikteLetter) plaats(letter, beeldpunt.x, beeldpunt.y, beeldpunt.afmeting);
  }

  function verplaats(event: PointerEvent<SVGSVGElement>) {
    const actief = slepen.current;
    if (!actief || actief.pointerId !== event.pointerId) return;
    const beeldpunt = positie(event);
    if (beeldpunt) plaats(actief.letter, beeldpunt.x, beeldpunt.y, beeldpunt.afmeting);
  }

  function toetsenbordPlaats(event: KeyboardEvent<SVGSVGElement>) {
    if (!geselecteerd) return;
    const richtingen: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const richting = richtingen[event.key];
    if (!richting && event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    const afmeting = afmetingen(event.currentTarget);
    const bestaand = concept.find(({ letter }) => letter === geselecteerd);
    if (!bestaand) plaats(geselecteerd, 0.5, 0.5, afmeting);
    else if (richting) {
      const stap = markerGrootte(afmeting) * (event.shiftKey ? 0.5 : 0.15);
      plaats(geselecteerd, bestaand.x + richting[0] * stap / afmeting.breedte, bestaand.y + richting[1] * stap / afmeting.hoogte, afmeting);
    }
  }

  return (
    <dialog
      ref={dialoog}
      aria-labelledby="foto-markeren-titel"
      onCancel={(event) => { event.preventDefault(); onSluiten(); }}
      className="m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-3xl overflow-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="foto-markeren-titel" className="text-lg font-bold">{titel} markeren</h2>
          <p className="mt-1 text-sm text-slate-600">Kies een letter en tik op de foto. Versleep een kader om het te verplaatsen.</p>
        </div>
        <button type="button" aria-label="Sluiten" onClick={onSluiten} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-slate-200 text-lg">×</button>
      </div>
      <div className="my-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Letters voor fotomarkering">
        {FOTO_LETTERS.map((letter) => {
          const geplaatst = concept.some((marker) => marker.letter === letter);
          return (
            <button type="button" key={letter} onClick={() => setGeselecteerd(letter)} aria-pressed={geselecteerd === letter} aria-label={`Letter ${letter}${geplaatst ? ", geplaatst" : ""}`} className={`relative grid min-h-10 min-w-10 place-items-center rounded-lg border text-sm font-bold focus-visible:outline-2 focus-visible:outline-blue-600 ${geselecteerd === letter ? "border-blue-700 bg-blue-700 text-white" : geplaatst ? "border-amber-500 bg-amber-100 text-slate-950" : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"}`}>
              {letter}
            </button>
          );
        })}
        {concept.some(({ letter }) => letter === geselecteerd) && (
          <button type="button" onClick={() => setConcept((huidig) => huidig.filter(({ letter }) => letter !== geselecteerd))} className="min-h-10 rounded-lg px-2 text-sm font-semibold text-red-700 hover:bg-red-50">
            Wis {geselecteerd}
          </button>
        )}
      </div>
      <p className="sr-only">Met het toetsenbord: kies een letter, ga met Tab naar de foto, plaats met Enter en verplaats met de pijltjestoetsen.</p>
      <AfstappingFotoBeeld url={url} titel={titel} markeringen={concept} editor={{ geselecteerd, interactie: {
        onPointerDown: startSlepen,
        onPointerMove: verplaats,
        onLostPointerCapture: () => { slepen.current = null; },
        onKeyDown: toetsenbordPlaats,
      } }} />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onSluiten} className="min-h-11 rounded-lg border border-slate-200 px-3 text-sm font-semibold">Annuleren</button>
        <button type="button" onClick={() => onToepassen([...concept].sort((a, b) => a.letter.localeCompare(b.letter)))} className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800">Markeringen toepassen</button>
      </div>
    </dialog>
  );
}
