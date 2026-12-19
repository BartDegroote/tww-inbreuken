import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { Packer } from "docx";
import JSZip from "jszip";

import { maakWordDocument, type WordInbreuk, type WordInspectie } from "../lib/word-export";

const foto = {
  naam: "Voorbeeldfoto.png",
  data: new Uint8Array(Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAALklEQVR42u3NMQEAMAgAIF0Ve5nSgIvg6QMFyOqJCy+OiMVisVgsFovFYrF49wHTKwFxuzAm7gAAAABJRU5ErkJggg==",
    "base64",
  )),
  breedte: 400,
  hoogte: 300,
};

const voorbeeld: WordInbreuk = {
  inbreukType: "STANDAARD",
  beschrijving: "De vastgestelde tekortkoming staat hier beschreven. Deze voorbeeldtekst is bewust lang genoeg om op verschillende regels door te lopen.",
  inCasu: "",
  vaststellingen: [{
    tekst: "Tijdens het inspectiebezoek werd de werkpost bekeken. De foto onderaan verduidelijkt waar de vaststelling precies werd gedaan.",
    specifiekeElementen: ["Bij de werkpost ontbrak een voorziening. Dat is het eerste detailpunt van deze vaststelling.", "Tweede detailpunt."],
    eigenElementen: [],
  }],
  fotos: [foto],
  toelichting: "",
  aanvulling: "",
  wettelijkeVerwijzing: "Dit is de wettelijke verwijzing bij de vaststelling.",
};

async function leesExport(inbreuken: WordInbreuk[], opties: Partial<WordInspectie> = {}, controleBestand?: string) {
  const buffer = await Packer.toBuffer(maakWordDocument({
    onderneming: "Voorbeeldonderneming",
    adres: "Voorbeeldstraat 1",
    inspectiedatum: "2026-12-19",
    inspecteur: "Inspecteur Voorbeeld",
    flow: "02/2026/1",
    inbreuken,
    ...opties,
  }));
  if (controleBestand && process.env.TWW_WORD_TESTMAP) {
    await writeFile(join(process.env.TWW_WORD_TESTMAP, controleBestand), buffer);
  }
  const zip = await JSZip.loadAsync(buffer);
  const document = await zip.file("word/document.xml")?.async("string");
  assert.ok(document);
  return Array.from(document.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g), ([xml]) => ({
    xml,
    tekst: Array.from(xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g), ([, tekst]) => tekst).join(""),
    spacing: xml.match(/<w:spacing\b[^>]*\/>/)?.[0] ?? "",
  }));
}

test("Een inbreuk heeft 4, 3 en 6 pt op de blokovergangen zonder andere regelafstand", async () => {
  const regels = await leesExport([voorbeeld], {}, "afstanden.docx");
  const begin = regels.findIndex(({ tekst }) => tekst === voorbeeld.beschrijving);
  assert.ok(begin >= 0);
  const [beschrijving, vaststelling, detail, tweedeDetail, fotoRij, verwijzing] = regels.slice(begin, begin + 6);
  assert.match(beschrijving.xml, /<w:numPr>/);
  assert.match(vaststelling.tekst, /^☐\tTijdens het inspectiebezoek/);
  assert.match(vaststelling.spacing, /w:before="80"/);
  assert.match(detail.tekst, /^▪\tBij de werkpost/);
  assert.match(detail.spacing, /w:before="60"/);
  assert.match(tweedeDetail.spacing, /w:before="0"/);
  assert.match(fotoRij.xml, /<w:drawing>/);
  assert.match(fotoRij.spacing, /w:before="120"/);
  assert.match(fotoRij.spacing, /w:after="120"/);
  assert.equal(verwijzing.tekst, voorbeeld.wettelijkeVerwijzing);
  assert.match(verwijzing.spacing, /w:before="120"/);
  assert.match(verwijzing.spacing, /w:after="360"/);
  for (const regel of [beschrijving, vaststelling, detail, tweedeDetail, verwijzing]) {
    assert.match(regel.spacing, /w:line="240"/);
  }
});

test("Elementen die de vaststelling vervangen beginnen na 4 pt; de volgende blijven compact", async () => {
  const regels = await leesExport([{ ...voorbeeld, specifiekeElementenAlsSituering: true, fotos: [] }]);
  const eerste = regels.findIndex(({ tekst }) => tekst.startsWith("☐\tBij de werkpost"));
  assert.ok(eerste >= 0);
  assert.match(regels[eerste].spacing, /w:before="80"/);
  assert.equal(regels[eerste + 1].tekst, "☐\tTweede detailpunt.");
  assert.match(regels[eerste + 1].spacing, /w:before="0"/);
  assert.equal(regels[eerste + 2].tekst, voorbeeld.wettelijkeVerwijzing);
  assert.match(regels[eerste + 2].spacing, /w:before="120"/);
});

test("Fotoparagrafen bij andere opmerkingen houden hun bestaande afstand", async () => {
  const regels = await leesExport([{ ...voorbeeld, fotos: [] }], {
    andereOpmerkingen: [{ tekst: "Voorbeeldopmerking.", fotos: [foto] }],
  });
  const fotoRij = regels.find(({ xml }) => xml.includes("<w:drawing>"));
  assert.ok(fotoRij);
  assert.match(fotoRij.spacing, /w:before="50"/);
  assert.match(fotoRij.spacing, /w:after="140"/);
});

test("Tussen inbreuken staat 12 pt, met en zonder voorafgaande wettelijke verwijzing", async () => {
  const regels = await leesExport([
    { ...voorbeeld, wettelijkeVerwijzing: "Eerste regel van de verwijzing.\nTweede regel van de verwijzing." },
    { ...voorbeeld, beschrijving: "Tweede inbreuk zonder wettelijke verwijzing.", fotos: [], vaststellingen: [], wettelijkeVerwijzing: "" },
    { ...voorbeeld, beschrijving: "Derde inbreuk.", fotos: [], vaststellingen: [] },
  ], {}, "tussen-inbreuken.docx");
  const eersteRegel = regels.find(({ tekst }) => tekst === "Eerste regel van de verwijzing.");
  assert.ok(eersteRegel);
  assert.match(eersteRegel.spacing, /w:after="360"/);
  const laatsteRegel = regels.find(({ tekst }) => tekst === "Tweede regel van de verwijzing.");
  assert.ok(laatsteRegel);
  assert.match(laatsteRegel.spacing, /w:after="0"/);
  const tweede = regels.findIndex(({ tekst }) => tekst === "Tweede inbreuk zonder wettelijke verwijzing.");
  const derde = regels.findIndex(({ tekst }) => tekst === "Derde inbreuk.");
  assert.ok(tweede >= 0);
  assert.equal(derde, tweede + 1);
  for (const kop of [regels[tweede], regels[derde]]) {
    assert.match(kop.spacing, /w:before="240"/);
    assert.match(kop.spacing, /w:line="240"/);
    assert.match(kop.xml, /<w:numPr>/);
  }
  assert.match(regels[derde + 1].spacing, /w:after="360"/);
});

test("Dezelfde 12 pt geldt voor en na een EAO-inbreuk", async () => {
  const regels = await leesExport([
    { ...voorbeeld, fotos: [] },
    {
      ...voorbeeld,
      beschrijving: "Inbreuk met EAO-codes.",
      inbreukType: "EAO_CODES",
      fotos: [],
      wettelijkeVerwijzing: "Verwijzing bij de EAO-inbreuk.",
      afwijkendeGebeurtenisCode: "51",
      betrokkenVoorwerpCode: "01.02",
      soortLetselCode: "020",
    },
    { ...voorbeeld, beschrijving: "Inbreuk na de EAO-inbreuk.", fotos: [] },
  ], {
    ernstigArbeidsongeval: {
      slachtofferVoornaam: "Alex",
      slachtofferNaam: "Voorbeeld",
      ongevalsdatum: "2026-12-19",
      slachtofferWerkHervat: null,
      werkhervattingsdatum: "",
      werkpostBezocht: null,
      actieplanBeoordeeld: false,
    },
  });
  for (const tekst of ["Inbreuk met EAO-codes.", "Inbreuk na de EAO-inbreuk."]) {
    const kop = regels.find((regel) => regel.tekst === tekst);
    assert.ok(kop);
    assert.match(kop.spacing, /w:before="240"/);
    assert.match(kop.xml, /<w:numPr>/);
  }
  const verwijzing = regels.find(({ tekst }) => tekst === "Verwijzing bij de EAO-inbreuk.");
  assert.ok(verwijzing);
  assert.match(verwijzing.spacing, /w:after="0"/);
});
