export type BriefSegment = { tekst: string; vet?: boolean; grijs?: boolean };
export type BriefAlinea = { segmenten: BriefSegment[]; opsomming?: "punt" | number };

export function briefTekst(alineas: readonly BriefAlinea[]): string {
  return alineas.map(({ segmenten }) => segmenten.map(({ tekst }) => tekst).join("")).join("\n");
}

export function leesBriefAlineas(editor: HTMLElement): BriefAlinea[] {
  const resultaat: BriefAlinea[] = [];
  let segmenten: BriefSegment[] = [];

  function voegToe(tekst: string, vet: boolean, grijs: boolean) {
    if (!tekst) return;
    const laatste = segmenten.at(-1);
    if (laatste && Boolean(laatste.vet) === vet && Boolean(laatste.grijs) === grijs) laatste.tekst += tekst;
    else segmenten.push({ tekst, ...(vet && { vet }), ...(grijs && { grijs }) });
  }

  function sluitAlinea(opsomming?: BriefAlinea["opsomming"], leegToestaan = false) {
    if (segmenten.length || leegToestaan) resultaat.push({ segmenten, ...(opsomming && { opsomming }) });
    segmenten = [];
  }

  function bezoek(knoop: Node, vet = false, grijs = false, inLijst = false) {
    if (knoop.nodeType === 3) {
      voegToe((knoop.textContent ?? "").replace(/\r\n?/g, "\n").replaceAll("\u00a0", " ")
        .replace(/\p{Cc}/gu, (teken) => teken === "\n" ? teken : " "), vet, grijs);
      return;
    }
    if (knoop.nodeType !== 1) return;
    const element = knoop as HTMLElement;
    const tag = element.tagName;
    if (tag === "BR") {
      // De lege BR aan het einde van een blok is alleen een cursorplaceholder.
      if (inLijst) {
        if (element.nextSibling) voegToe("\n", false, false);
      } else {
        sluitAlinea(undefined, Boolean(element.nextSibling) || element.parentElement === editor);
      }
      return;
    }

    const fontWeight = element.style.fontWeight;
    const kleur = (element.style.color || element.getAttribute("color") || "").replace(/\s/g, "").toLowerCase();
    const donkergrijs = kleur === "rgb(71,85,105)" || kleur === "rgba(71,85,105,1)" || kleur === "#475569";
    const volgendVet = fontWeight
      ? fontWeight === "bold" || Number.parseInt(fontWeight, 10) >= 600
      : vet || tag === "B" || tag === "STRONG";
    const volgendGrijs = kleur ? donkergrijs : grijs;

    if (tag === "UL" || tag === "OL") {
      sluitAlinea();
      let nummer = Math.max(1, Number.parseInt(element.getAttribute("start") ?? "1", 10) || 1);
      for (const item of Array.from(element.children)) {
        if (item.tagName !== "LI") continue;
        const expliciet = Number.parseInt(item.getAttribute("value") ?? "", 10);
        if (expliciet > 0) nummer = expliciet;
        bezoek(item, volgendVet, volgendGrijs, true);
        sluitAlinea(tag === "OL" ? nummer++ : "punt", true);
      }
      return;
    }

    const blok = !inLijst && (tag === "DIV" || tag === "P");
    if (blok) sluitAlinea();
    const aantalVoor = resultaat.length;
    for (const kind of Array.from(element.childNodes)) bezoek(kind, volgendVet, volgendGrijs, inLijst);
    if (blok) sluitAlinea(undefined, resultaat.length === aantalVoor);
  }

  for (const knoop of Array.from(editor.childNodes)) bezoek(knoop);
  sluitAlinea();
  return resultaat;
}
