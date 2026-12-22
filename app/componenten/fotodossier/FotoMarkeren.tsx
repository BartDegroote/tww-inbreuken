"use client";

import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type PointerEvent } from "react";

import {
  FOTO_LETTERS, isFotoLetter, leesFotoPijl, MAX_FOTO_PIJLEN, type FotoLetter, type FotoMarkering, type FotoPijl, type FotoPunt,
} from "@/lib/afstapping-fotos";
import { draaiFotoPunt, gedraaideFotoMaat, type FotoRotatie } from "@/lib/foto-rotatie";

type Afmeting = { breedte: number; hoogte: number };
type Props = {
  url: string;
  titel: string;
  markeringen: FotoMarkering[];
  pijlen: FotoPijl[];
  rotatie?: FotoRotatie;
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

type SvgInteractie = Pick<ComponentProps<"svg">, "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onLostPointerCapture" | "onKeyDown">;

function PijlBeeld({ pijl, afmeting }: { pijl: FotoPijl; afmeting: Afmeting }) {
  const { breedte, hoogte } = afmeting;
  const x1 = pijl.begin.x * breedte, y1 = pijl.begin.y * hoogte;
  const x2 = pijl.einde.x * breedte, y2 = pijl.einde.y * hoogte;
  const dx = x2 - x1, dy = y2 - y1;
  const afstand = Math.hypot(dx, dy);
  if (!afstand) return null;
  // Dezelfde kleur, schaal en open pijlpunt als in de gewone inspecties.
  const schaal = Math.min(1, 2400 / Math.max(breedte, hoogte));
  const kort = Math.min(breedte, hoogte) * schaal;
  const lijndikte = Math.max(9, Math.min(30, kort * 0.012)) / schaal;
  const rand = Math.max(4, Math.min(12, lijndikte * schaal * 0.48)) / schaal;
  const kop = Math.min(Math.max(38, Math.min(150, kort * 0.065)) / schaal, afstand * 0.8);
  const hoek = Math.atan2(dy, dx);
  const open = Math.PI / 6.5;
  const d = `M ${x1} ${y1} L ${x2} ${y2} M ${x2 - kop * Math.cos(hoek - open)} ${y2 - kop * Math.sin(hoek - open)} L ${x2} ${y2} L ${x2 - kop * Math.cos(hoek + open)} ${y2 - kop * Math.sin(hoek + open)}`;
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
      <path d={d} stroke="white" strokeWidth={lijndikte + rand * 2} />
      <path d={d} stroke="#ef233c" strokeWidth={lijndikte} />
    </g>
  );
}

export function FotoBeeld({ url, titel, markeringen, pijlen, rotatie = 0, editor }: Props & {
  editor?: { actief: boolean; geselecteerd: FotoLetter | null; voorlopigePijl: FotoPijl | null; interactie: SvgInteractie };
}) {
  const [bronMaat, setBronMaat] = useState<Afmeting | null>(null);
  const afmeting = bronMaat && gedraaideFotoMaat(bronMaat.breedte, bronMaat.hoogte, rotatie);
  const gedraaid = rotatie % 2 !== 0;

  return (
    <span className={`relative block w-full overflow-hidden rounded-lg bg-slate-100 [container-type:size] ${editor ? "h-[min(54dvh,34rem)]" : "aspect-[4/3]"}`}>
      {/* Private foto's vereisen de sessiecookie en blijven buiten de afbeeldingscache. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={titel}
        loading={editor ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        onLoad={({ currentTarget: foto }) => setBronMaat({ breedte: foto.naturalWidth, hoogte: foto.naturalHeight })}
        className="absolute left-1/2 top-1/2 object-contain"
        style={{ width: gedraaid ? "100cqh" : "100%", height: gedraaid ? "100cqw" : "100%",
          maxWidth: "none", transform: `translate(-50%, -50%) rotate(${rotatie * 90}deg)` }}
      />
      {afmeting && (editor || markeringen.length > 0 || pijlen.length > 0) && (
        <svg
          viewBox={`0 0 ${afmeting.breedte} ${afmeting.hoogte}`}
          preserveAspectRatio="xMidYMid meet"
          className={`absolute inset-0 h-full w-full ${editor ? "touch-none select-none focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-600" : "pointer-events-none"} ${editor?.actief ? "cursor-crosshair" : ""}`}
          aria-hidden={editor ? undefined : true}
          aria-label={editor ? "Foto om markeringen op te plaatsen" : undefined}
          role={editor ? "group" : undefined}
          tabIndex={editor ? 0 : undefined}
          {...editor?.interactie}
        >
          {editor && <rect width={afmeting.breedte} height={afmeting.hoogte} fill="transparent" pointerEvents="all" />}
          {pijlen.map((pijl, index) => <PijlBeeld key={index} pijl={pijl} afmeting={afmeting} />)}
          {editor?.voorlopigePijl && <PijlBeeld pijl={editor.voorlopigePijl} afmeting={afmeting} />}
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

export default function FotoMarkeren({ url, titel, markeringen, pijlen, rotatie = 0, onToepassen, onSluiten }: Props & {
  onToepassen: (markeringen: FotoMarkering[], pijlen: FotoPijl[], rotatie: FotoRotatie) => void;
  onSluiten: () => void;
}) {
  const [concept, setConcept] = useState(markeringen);
  const [gereedschap, setGereedschap] = useState<FotoLetter | "PIJL">("PIJL");
  const geselecteerd = gereedschap === "PIJL" ? null : gereedschap;
  const [conceptPijlen, setConceptPijlen] = useState(pijlen);
  const [conceptRotatie, setConceptRotatie] = useState(rotatie);
  const [voorlopigePijl, setVoorlopigePijl] = useState<FotoPijl | null>(null);
  const dialoog = useRef<HTMLDialogElement>(null);
  const slepen = useRef<({ letter: FotoLetter; pointerId: number } | { begin: FotoPunt; pointerId: number }) | null>(null);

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
    const beeldpunt = positie(event);
    if (!beeldpunt || beeldpunt.x < 0 || beeldpunt.x > 1 || beeldpunt.y < 0 || beeldpunt.y > 1) return;
    if (gereedschap === "PIJL") {
      if (conceptPijlen.length >= MAX_FOTO_PIJLEN) return;
      event.preventDefault();
      slepen.current = { begin: { x: beeldpunt.x, y: beeldpunt.y }, pointerId: event.pointerId };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }

    const aangeduid = (event.target as Element).closest("[data-letter]")?.getAttribute("data-letter");
    const aangeklikteLetter = isFotoLetter(aangeduid) ? aangeduid : null;
    const letter = aangeklikteLetter ?? geselecteerd;
    if (!letter) return;
    event.preventDefault();
    slepen.current = { letter, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    setGereedschap(letter);
    if (!aangeklikteLetter) plaats(letter, beeldpunt.x, beeldpunt.y, beeldpunt.afmeting);
  }

  function verplaats(event: PointerEvent<SVGSVGElement>) {
    const actief = slepen.current;
    if (!actief || actief.pointerId !== event.pointerId) return;
    const beeldpunt = positie(event);
    if (!beeldpunt) return;
    if ("letter" in actief) {
      plaats(actief.letter, beeldpunt.x, beeldpunt.y, beeldpunt.afmeting);
    } else {
      setVoorlopigePijl(maakPijl(actief.begin, beeldpunt));
    }
  }

  function maakPijl(begin: FotoPunt, punt: FotoPunt) {
    const einde = { x: Math.max(0, Math.min(1, punt.x)), y: Math.max(0, Math.min(1, punt.y)) };
    return leesFotoPijl({ begin, einde });
  }

  function voltooiSlepen(event: PointerEvent<SVGSVGElement>) {
    const actief = slepen.current;
    if (!actief || actief.pointerId !== event.pointerId) return;
    if ("begin" in actief) {
      const beeldpunt = positie(event);
      const pijl = beeldpunt && maakPijl(actief.begin, beeldpunt);
      if (pijl) setConceptPijlen((huidig) => huidig.length < MAX_FOTO_PIJLEN ? [...huidig, pijl] : huidig);
    }
    annuleerSlepen();
  }

  function annuleerSlepen() {
    slepen.current = null;
    setVoorlopigePijl(null);
  }

  function draai(rechts: boolean) {
    annuleerSlepen();
    const punt = (waarde: FotoPunt) => draaiFotoPunt(waarde, 1, 1, rechts);
    setConceptRotatie((huidig) => ((huidig + (rechts ? 1 : 3)) % 4) as FotoRotatie);
    setConcept((huidig) => huidig.map((marker) => ({ letter: marker.letter, ...punt(marker) })));
    setConceptPijlen((huidig) => huidig.map(({ begin, einde }) => ({ begin: punt(begin), einde: punt(einde) })));
  }
  function toetsenbordPlaats(event: KeyboardEvent<SVGSVGElement>) {
    const richtingen: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const richting = richtingen[event.key];
    if (!richting && event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    const afmeting = afmetingen(event.currentTarget);
    if (gereedschap === "PIJL") {
      const bestaandePijl = conceptPijlen.at(-1) ?? { begin: { x: 0.35, y: 0.5 }, einde: { x: 0.65, y: 0.5 } };
      const stap = markerGrootte(afmeting) * (event.shiftKey ? 0.5 : 0.2);
      const punt = event.altKey ? "begin" : "einde";
      const verplaatst = richting ? {
        ...bestaandePijl,
        [punt]: houdBinnenFoto(bestaandePijl[punt].x + richting[0] * stap / afmeting.breedte, bestaandePijl[punt].y + richting[1] * stap / afmeting.hoogte, afmeting),
      } : bestaandePijl;
      const geldig = leesFotoPijl(verplaatst);
      if (geldig) setConceptPijlen((huidig) => [...huidig.slice(0, -1), geldig]);
      return;
    }
    const letter = gereedschap;
    const bestaand = concept.find((marker) => marker.letter === letter);
    if (!bestaand) plaats(letter, 0.5, 0.5, afmeting);
    else if (richting) {
      const stap = markerGrootte(afmeting) * (event.shiftKey ? 0.5 : 0.15);
      plaats(letter, bestaand.x + richting[0] * stap / afmeting.breedte, bestaand.y + richting[1] * stap / afmeting.hoogte, afmeting);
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
          <h2 id="foto-markeren-titel" className="text-lg font-bold">{titel} bewerken</h2>
          <p className="mt-1 text-sm text-slate-600">{gereedschap === "PIJL"
            ? conceptPijlen.length >= MAX_FOTO_PIJLEN ? "Maximum aantal pijlen bereikt. Wis eerst een pijl om er een toe te voegen." : "Sleep van de staart naar het punt dat je wilt aanduiden."
            : "Kies een letter en tik op de foto. Versleep een kader om het te verplaatsen."}</p>
        </div>
        <button type="button" aria-label="Sluiten" onClick={onSluiten} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-slate-200 text-lg">×</button>
      </div>
      <div className="my-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Fotomarkeringen">
        {FOTO_LETTERS.map((letter) => {
          const geplaatst = concept.some((marker) => marker.letter === letter);
          return (
            <button type="button" key={letter} onClick={() => setGereedschap(letter)} aria-pressed={geselecteerd === letter} aria-label={`Letter ${letter}${geplaatst ? ", geplaatst" : ""}`} className={`relative grid min-h-10 min-w-10 place-items-center rounded-lg border text-sm font-bold focus-visible:outline-2 focus-visible:outline-blue-600 ${geselecteerd === letter ? "border-blue-700 bg-blue-700 text-white" : geplaatst ? "border-amber-500 bg-amber-100 text-slate-950" : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"}`}>
              {letter}
            </button>
          );
        })}
        <button type="button" onClick={() => setGereedschap("PIJL")} aria-pressed={gereedschap === "PIJL"} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-blue-600 ${gereedschap === "PIJL" ? "border-red-700 bg-red-700 text-white" : conceptPijlen.length ? "border-red-300 bg-red-50 text-red-800" : "border-slate-200 text-slate-800 hover:bg-slate-50"}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M5 19 19 5m-8 0h8v8" /></svg>
          Pijl
        </button>
        {concept.some(({ letter }) => letter === geselecteerd) && (
          <button type="button" onClick={() => setConcept((huidig) => huidig.filter(({ letter }) => letter !== geselecteerd))} className="min-h-10 rounded-lg px-2 text-sm font-semibold text-red-700 hover:bg-red-50">
            Wis {geselecteerd}
          </button>
        )}
      </div>
      <p className="sr-only">Met het toetsenbord: kies een gereedschap, ga met Tab naar de foto, plaats met Enter en verplaats met de pijltjestoetsen. Houd Alt ingedrukt om het beginpunt van een pijl te verplaatsen.</p>
      <FotoBeeld url={url} titel={titel} markeringen={concept} pijlen={conceptPijlen} rotatie={conceptRotatie} editor={{ actief: true, geselecteerd, voorlopigePijl, interactie: {
        onPointerDown: startSlepen,
        onPointerMove: verplaats,
        onPointerUp: voltooiSlepen,
        onPointerCancel: annuleerSlepen,
        onLostPointerCapture: annuleerSlepen,
        onKeyDown: toetsenbordPlaats,
      } }} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => draai(false)} className="min-h-11 rounded-lg border border-slate-200 px-3 text-sm font-semibold">↶ Links draaien</button>
          <button type="button" onClick={() => draai(true)} className="min-h-11 rounded-lg border border-slate-200 px-3 text-sm font-semibold">↷ Rechts draaien</button>
          <button type="button" disabled={!conceptPijlen.length} onClick={() => setConceptPijlen((huidig) => huidig.slice(0, -1))} className="min-h-11 rounded-lg border border-slate-200 px-3 text-sm font-semibold disabled:opacity-40">Ongedaan maken</button>
          <button type="button" disabled={!conceptPijlen.length} onClick={() => setConceptPijlen([])} className="min-h-11 rounded-lg border border-slate-200 px-3 text-sm font-semibold disabled:opacity-40">Pijlen wissen</button>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onSluiten} className="min-h-11 rounded-lg border border-slate-200 px-3 text-sm font-semibold">Annuleren</button>
          <button type="button" onClick={() => onToepassen([...concept].sort((a, b) => a.letter.localeCompare(b.letter)), conceptPijlen, conceptRotatie)} className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800">Foto toepassen</button>
        </div>
      </div>
    </dialog>
  );
}
