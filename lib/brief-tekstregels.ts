import type { BriefAlinea, BriefSegment } from "./brief-inhoud";

type Meet = (tekst: string, vet: boolean) => number;
export type BriefRegel = { segmenten: BriefSegment[]; inspringing: number; voorvoegsel?: string };

function voegToe(doel: BriefSegment[], segment: BriefSegment) {
  const laatste = doel.at(-1);
  if (laatste && Boolean(laatste.vet) === Boolean(segment.vet) && Boolean(laatste.grijs) === Boolean(segment.grijs)) {
    laatste.tekst += segment.tekst;
  } else doel.push({ ...segment });
}

export function maakBriefRegels(alineas: readonly BriefAlinea[], maximaleBreedte: number, meet: Meet): BriefRegel[] {
  const resultaat: BriefRegel[] = [];
  for (const { segmenten, opsomming } of alineas) {
    let voorvoegsel = opsomming === "punt" ? "•" : opsomming ? `${opsomming}.` : undefined;
    const inspringing = opsomming ? Math.max(19, meet(voorvoegsel ?? "", false) + 8) : 0;
    const breedte = maximaleBreedte - inspringing;
    let regel: BriefSegment[] = [];
    let woord: BriefSegment[] = [];
    let spatie: BriefSegment | undefined;
    const maat = (delen: BriefSegment[]) => delen.reduce((som, deel) => som + meet(deel.tekst, Boolean(deel.vet)), 0);

    function sluitRegel() {
      resultaat.push({ segmenten: regel, inspringing, voorvoegsel });
      voorvoegsel = undefined;
      regel = [];
      spatie = undefined;
    }

    function voegWoordToe() {
      if (!woord.length) return;
      const delen = [...regel.map((deel) => ({ ...deel }))];
      if (delen.length && spatie) voegToe(delen, spatie);
      for (const deel of woord) voegToe(delen, deel);
      if (maat(delen) <= breedte) {
        regel = delen;
      } else {
        if (regel.length) sluitRegel();
        if (maat(woord) <= breedte) {
          regel = woord;
        } else {
          for (const deel of woord) {
            for (const teken of deel.tekst) {
              const volgend = [...regel.map((deel) => ({ ...deel }))];
              const toevoeging = { ...deel, tekst: teken };
              voegToe(volgend, toevoeging);
              if (regel.length && maat(volgend) > breedte) {
                sluitRegel();
                voegToe(regel, toevoeging);
              } else regel = volgend;
            }
          }
        }
      }
      woord = [];
      spatie = undefined;
    }

    for (const deel of segmenten) {
      for (const teken of deel.tekst.normalize("NFC").replace(/\r\n?/g, "\n")) {
        if (teken === "\n") {
          voegWoordToe();
          sluitRegel();
        } else if (/\s/u.test(teken)) {
          voegWoordToe();
          spatie ??= { ...deel, tekst: " " };
        } else if (!/\p{Cc}/u.test(teken)) {
          voegToe(woord, { ...deel, tekst: teken });
        }
      }
    }
    voegWoordToe();
    sluitRegel();
  }
  return resultaat;
}
