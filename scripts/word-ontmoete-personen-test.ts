import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { Packer } from "docx";
import JSZip from "jszip";

import { maakWordDocument, type WordInspectie } from "../lib/word-export";

const voorbeeld: WordInspectie = {
  onderneming: "Voorbeeldonderneming",
  adres: "Voorbeeldstraat 1",
  inspectiedatum: "2026-12-18",
  inspecteur: "Inspecteur Voorbeeld",
  flow: "02/2026/1",
  inbreuken: [{
    inbreukType: "STANDAARD",
    beschrijving: "Voorbeeld van een vaststelling.",
    inCasu: "",
    toelichting: "",
    aanvulling: "",
    wettelijkeVerwijzing: "",
  }],
};
const titel = "Personen ontmoet tijdens het inspectiebezoek:";
const volgendeTitel = "Niet-beperkende lijst van vaststellingen";

async function leesPersonenblok(ontmoetePersonen: WordInspectie["ontmoetePersonen"], voorbeeldBestand?: string) {
  const buffer = await Packer.toBuffer(maakWordDocument({ ...voorbeeld, ontmoetePersonen }));
  if (voorbeeldBestand && process.env.TWW_WORD_TESTMAP) {
    await writeFile(join(process.env.TWW_WORD_TESTMAP, voorbeeldBestand), buffer);
  }
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file("word/document.xml")?.async("string");
  assert.ok(xml);
  const paragrafen = Array.from(xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g), ([xml]) => ({
    xml,
    tekst: Array.from(xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g), ([, tekst]) => tekst).join(""),
  }));
  const start = paragrafen.findIndex(({ tekst }) => tekst === titel);
  const einde = paragrafen.findIndex(({ tekst }) => tekst.startsWith(volgendeTitel));
  assert.ok(start >= 0 && einde > start);
  return paragrafen.slice(start + 1, einde);
}

test("Zonder ontmoete personen komt één ongenummerde schuine streep direct onder de titel", async () => {
  const regels = await leesPersonenblok([], "zonder-personen.docx");
  assert.equal(regels[0]?.tekst, "/");
  assert.doesNotMatch(regels[0].xml, /<w:numPr>/);
  assert.deepEqual(regels.map(({ tekst }) => tekst).filter(Boolean), ["/"]);
});

test("Een lege of onvolledige lijst wordt niet als ingevuld geëxporteerd", async () => {
  assert.equal((await leesPersonenblok(undefined))[0]?.tekst, "/");
  assert.equal((await leesPersonenblok([{ naam: " ", functie: " " }]))[0]?.tekst, "/");
});

test("Ingevulde personen behouden hun opsomming, zonder schuine streep", async () => {
  const regels = await leesPersonenblok([
    { aanspreking: "HEER", naam: "Alex Voorbeeld", functie: "HR-manager" },
  ], "met-personen.docx");
  assert.equal(regels[0]?.tekst, "de heer Alex Voorbeeld, HR-manager");
  assert.match(regels[0].xml, /<w:numPr>/);
  assert.ok(regels.every(({ tekst }) => tekst !== "/"));
});
