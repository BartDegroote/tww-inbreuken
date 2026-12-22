"use client";

import { useEffect, useRef } from "react";

import { leesBriefAlineas, type BriefAlinea } from "@/lib/brief-inhoud";

const knop = "inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50";

const opmaak = [
  { opdracht: "bold", label: "Vet", voorbeeld: "B" },
  { opdracht: "foreColor", label: "Donkergrijs", voorbeeld: "A" },
  { opdracht: "insertUnorderedList", label: "Opsomming", voorbeeld: "•" },
  { opdracht: "insertOrderedList", label: "Nummering", voorbeeld: "1." },
  { opdracht: "removeFormat", label: "Opmaak wissen", voorbeeld: "" },
] as const;

export default function BriefTeksteditor({ onChange, disabled }: { onChange: (waarde: BriefAlinea[]) => void; disabled: boolean }) {
  const editorRef = useRef<HTMLDivElement>(null);
  const bereikRef = useRef<Range | null>(null);

  function leesInhoud() {
    const editor = editorRef.current;
    if (editor) onChange(leesBriefAlineas(editor));
  }

  useEffect(() => {
    const bewaarSelectie = () => {
      const selectie = window.getSelection();
      const editor = editorRef.current;
      if (!editor || !selectie?.rangeCount) return;
      const bereik = selectie.getRangeAt(0);
      if (editor.contains(bereik.commonAncestorContainer)) bereikRef.current = bereik.cloneRange();
    };
    document.addEventListener("selectionchange", bewaarSelectie);
    return () => document.removeEventListener("selectionchange", bewaarSelectie);
  }, []);

  function pasToe(opdracht: typeof opmaak[number]["opdracht"]) {
    const editor = editorRef.current;
    if (!editor || disabled) return;
    editor.focus();
    const selectie = window.getSelection();
    const vorig = bereikRef.current;
    if (selectie && vorig && editor.contains(vorig.commonAncestorContainer)) {
      selectie.removeAllRanges();
      selectie.addRange(vorig);
    }
    if (opdracht === "foreColor") {
      const kleur = document.queryCommandValue("foreColor").replace(/\s/g, "").toLowerCase();
      document.execCommand(opdracht, false, ["rgb(71,85,105)", "rgba(71,85,105,1)", "#475569"].includes(kleur) ? "#0f172a" : "#475569");
    } else {
      document.execCommand(opdracht, false);
    }
    leesInhoud();
  }

  return (
    <section aria-labelledby="brief-inhoud-label">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <h2 id="brief-inhoud-label" className="text-sm font-bold text-slate-900">Inhoud</h2>
        <div role="group" aria-label="Tekstopmaak" className="flex flex-wrap gap-1.5">
          {opmaak.map(({ opdracht, label, voorbeeld }) => (
            <button type="button" className={knop} key={opdracht} disabled={disabled}
              onMouseDown={(event) => event.preventDefault()} onClick={() => pasToe(opdracht)}>
              {voorbeeld && <span aria-hidden="true" className={opdracht === "foreColor" ? "font-bold text-slate-600" : "font-bold"}>{voorbeeld}</span>}
              {label}
            </button>
          ))}
        </div>
      </div>
      <div id="schrijven-inhoud" ref={editorRef} contentEditable={!disabled} suppressContentEditableWarning
        role="textbox" aria-labelledby="brief-inhoud-label" aria-describedby="brief-inhoud-hulp" aria-multiline="true"
        aria-required="true" aria-disabled={disabled || undefined}
        onInput={leesInhoud}
        onPaste={(event) => {
          event.preventDefault();
          document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
          leesInhoud();
        }}
        onDrop={(event) => event.preventDefault()}
        className="min-h-44 max-h-[50dvh] w-full overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal leading-relaxed text-slate-950 shadow-sm outline-none [overflow-wrap:anywhere] focus:border-blue-600 focus:ring-2 focus:ring-blue-100 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
      />
      <p className="mt-1.5 text-xs text-slate-500" id="brief-inhoud-hulp">
        Selecteer tekst om die vet of donkergrijs te maken. Voor een lijst kies je Opsomming of Nummering.
      </p>
    </section>
  );
}
