import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { after, test } from "node:test";
import { crc32, deflateSync } from "node:zlib";

import { PDFDict, PDFDocument, PDFName, PDFPage } from "pdf-lib";

import { maakAfstappingPdfBestandsnaam, maakAfstappingPdfBuffer, maakFotodossierPdfBestandsnaam, maakFotodossierPdfBuffer, type AfstappingPdfGegevens } from "../lib/afstapping-pdf-export";
import { ontbrekendFotobijschrift, verplaatsDossierfoto } from "../lib/afstapping-fotos";

function testbeeld(breedte: number, hoogte: number) {
  const chunk = (id: string, data = Buffer.alloc(0)) => {
    const type = Buffer.from(id);
    const kop = Buffer.alloc(4);
    const crc = Buffer.alloc(4);
    kop.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(Buffer.concat([type, data])));
    return Buffer.concat([kop, type, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(breedte);
  ihdr.writeUInt32BE(hoogte, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  const lijn = 1 + breedte * 3;
  const basis = Buffer.alloc(lijn * hoogte);
  for (let y = 0; y < hoogte; y++) {
    for (let x = 0; x < breedte; x++) {
      const strook = Math.floor(x / (breedte / 4)) % 2;
      const vlak = y > hoogte * 0.21 && y < hoogte * 0.79;
      const tegel = y > hoogte * 0.3 && y < hoogte * 0.48 && x > breedte * 0.52 && x < breedte * 0.76;
      const v = tegel ? (strook ? 115 : 137) : vlak ? (strook ? 166 : 175) : 204;
      const offset = y * lijn + 1 + x * 3;
      basis[offset] = v; basis[offset + 1] = v + 9; basis[offset + 2] = v + 15;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(basis)),
    chunk("IEND"),
  ]);
}

const start: AfstappingPdfGegevens = {
  basis: { onderneming: "Voorbeeldonderneming", adres: "Voorbeeldstraat 12, 9000 Gent", datum: "2026-12-04", flow: "02/2026/412" },
  slachtoffer: { voornaam: "Voornaam", naam: "Voorbeeld", ongevalsdatum: "2026-12-03" },
  aanvulling: {
    ongevalsomschrijving: "Tijdens de afstapping werden de werkpost en de bediening bekeken. Foto 1 toont de positie van de bediening.",
    arbeidsauditoraat: { afdeling: "", naam: "" },
    merkType: "Voorbeeldmodel",
    serienummer: "TEST-2026-04",
    omgevingscheck: { verlichting: { gecontroleerd: true, notitie: "Plaatselijke verlichting ter hoogte van de bediening." } },
    werkgeverGeinformeerd: true,
    ondernemingen: [{
      id: "org-1", naam: "Voorbeeldonderneming", kbo: "0123.456.749", contactgegevens: "",
      werkgeverSlachtoffer: true, andereInspectiedienst: false, andereHoedanigheid: "AANNEMER",
    }],
    ontvangenDocumenten: [],
  },
  personen: [{ id: "persoon-1", aanspreking: "HEER", naam: "", voornaam: "Rik", achternaam: "Van Test", functie: "productiemanager", ondernemingId: "org-1" }],
  opmerkingen: [{ id: "opm-1", tekst: "Dit verslag bevat alleen voorbeeldgegevens." }],
  fotos: [],
};
const hoofding = await readFile("public/sjablonen/516-afstapping-hoofding.png");
const bron = await readFile("public/sjablonen/105-roken-sjabloon.pdf");
const landscape = testbeeld(960, 540);
const portrait = testbeeld(540, 790);
const landscape43 = testbeeld(720, 540);
const portrait34 = testbeeld(600, 800);
const foto = (index: number): AfstappingPdfGegevens["fotos"][number] => ({
  categorie: "DOSSIER",
  omschrijving: `Zicht op het bedieningspaneel (${index}). A: bediening. B: aanduiding naast de noodstop.`,
  markeringen: [{ letter: "A", x: 0.62, y: 0.3 }, { letter: "B", x: 0.39, y: 0.52 }],
  pijlen: [{ begin: { x: 0.19, y: 0.26 }, einde: { x: 0.53, y: 0.43 } }],
  laadBeeld: async () => ({
    type: "png",
    data: index % 4 === 3 ? landscape43 : index % 4 === 0 ? portrait34 : index % 2 ? landscape : portrait,
  }),
});

test("Een afstapping zonder foto’s is een vaste PDF met product 516", async () => {
  const bytes = await maakAfstappingPdfBuffer(hoofding, bron, {
    ...start,
    personen: [],
    opmerkingen: [],
    aanvulling: { ...start.aanvulling, merkType: "", serienummer: "", ondernemingen: [], omgevingscheck: {} },
  });
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(pdf.getTitle(), "Afstappingsverslag 516 - 02/2026/412");
  assert.equal(pdf.catalog.get(PDFName.of("AcroForm")), undefined);
  assert.equal(maakAfstappingPdfBestandsnaam(start.basis.flow, "Voorbeeldonderneming"), "02 2026 412 516 VOORBEELDONDERNEMING.pdf");
});

test("De tekstmarge is 20 mm en de gekoppelde onderneming staat in donkergrijze vierkante haakjes", async (t) => {
  const origineel = PDFPage.prototype.drawText;
  const tekenTekst = t.mock.method(PDFPage.prototype, "drawText", function (this: PDFPage, ...args: Parameters<typeof origineel>) {
    return origineel.apply(this, args);
  });
  await maakAfstappingPdfBuffer(hoofding, bron, {
    ...start,
    personen: [
      ...start.personen,
      { ...start.personen[0], id: "persoon-2", voornaam: "Noa", ondernemingId: "" },
    ],
  });
  const getekend = tekenTekst.mock.calls.map(({ arguments: args }) => args);
  const [, titel] = getekend.find(([tekst]) => tekst === "Afstappingsverslag") ?? [];
  assert.equal(titel?.x, 56.7);
  const [, persoon] = getekend.find(([tekst]) => tekst === "de heer Rik VAN TEST, productiemanager ") ?? [];
  const [, bedrijf] = getekend.find(([tekst]) => tekst === "[Voorbeeldonderneming]") ?? [];
  assert.ok(persoon?.x !== undefined && bedrijf?.x !== undefined);
  assert.ok(bedrijf.x > persoon.x);
  assert.equal(bedrijf.y, persoon.y);
  assert.deepEqual(bedrijf.color, { type: "RGB", red: 0.32, green: 0.37, blue: 0.44 });
  assert.equal(getekend.filter(([tekst]) => tekst.startsWith("[")).length, 1);
  assert.ok(getekend.some(([tekst]) => tekst === "de heer Noa VAN TEST, productiemanager"));
});

test("50 foto’s krijgen elk een eigen A4 met de juiste oriëntatie", async () => {
  const voortgang: number[] = [];
  const bytes = await maakAfstappingPdfBuffer(hoofding, bron, {
    ...start, fotos: Array.from({ length: 50 }, (_, index) => foto(index + 1)),
  }, (index, totaal) => { assert.equal(totaal, 50); voortgang.push(index); });
  assert.equal(voortgang.length, 50);
  assert.equal(voortgang.at(-1), 50);
  const pdf = await PDFDocument.load(bytes);
  const hoofdverslag = await PDFDocument.load(await maakAfstappingPdfBuffer(hoofding, bron, start));
  assert.equal(pdf.getPageCount(), hoofdverslag.getPageCount() + 50);
  for (const [index, blad] of pdf.getPages().slice(-50).entries()) {
    assert.equal(blad.getWidth() > blad.getHeight(), index % 2 === 0);
    const bronnen = blad.node.Resources()?.lookup(PDFName.of("XObject"), PDFDict);
    assert.equal(bronnen?.entries().length, 1, `Fotoblad ${index + 1} bevat precies één foto.`);
  }
  assert.equal(pdf.catalog.get(PDFName.of("AcroForm")), undefined);
});

test("Arbeidsauditoraat verschijnt alleen indien ingevuld, en staat vóór Acties", async (t) => {
  const origineel = PDFPage.prototype.drawText;
  const tekenTekst = t.mock.method(PDFPage.prototype, "drawText", function (this: PDFPage, ...args: Parameters<typeof origineel>) {
    return origineel.apply(this, args);
  });
  await maakAfstappingPdfBuffer(hoofding, bron, start);
  assert.ok(!tekenTekst.mock.calls.some(({ arguments: [tekst] }) => tekst === "Arbeidsauditoraat"));
  tekenTekst.mock.resetCalls();
  await maakAfstappingPdfBuffer(hoofding, bron, {
    ...start,
    aanvulling: { ...start.aanvulling, arbeidsauditoraat: { afdeling: "DENDERMONDE", naam: "Eline BOSMAN" } },
  });
  const regels = tekenTekst.mock.calls.map(({ arguments: [tekst] }) => tekst);
  const titel = regels.indexOf("Arbeidsauditoraat");
  assert.ok(titel !== -1 && titel < regels.indexOf("Acties"));
  assert.deepEqual(regels.slice(titel + 1, titel + 3), [
    "Afdeling: Arbeidsauditoraat Gent – afdeling Dendermonde",
    "Naam: Eline BOSMAN",
  ]);
});

test("Ook arbeidsmiddelfoto’s krijgen een apart blad met de oriëntatie van het beeld", async () => {
  const bytes = await maakAfstappingPdfBuffer(hoofding, bron, {
    ...start, fotos: [{ ...foto(1), categorie: "ARBEIDSMIDDEL" }, { ...foto(2), categorie: "IDENTIFICATIEPLAATJE" }],
  });
  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() >= 3);
  const [liggend, staand] = pdf.getPages().slice(-2);
  assert.ok(liggend.getWidth() > liggend.getHeight());
  assert.ok(staand.getWidth() < staand.getHeight());
  for (const blad of [liggend, staand]) {
    assert.equal(blad.node.Resources()?.lookup(PDFName.of("XObject"), PDFDict)?.entries().length, 1);
  }
});

test("Na verslepen volgen de fotobijlagen de gekozen volgorde", async () => {
  const fotos = verplaatsDossierfoto([{ ...foto(1), id: "liggend" }, { ...foto(2), id: "staand" }], "staand", "liggend");
  const bytes = await maakAfstappingPdfBuffer(hoofding, bron, { ...start, fotos });
  const pdf = await PDFDocument.load(bytes);
  const [staand, liggend] = pdf.getPages().slice(-2);
  assert.ok(staand.getWidth() < staand.getHeight());
  assert.ok(liggend.getWidth() > liggend.getHeight());
});

test("Een kwartslag wisselt de bladstand in beide PDF-exports zonder het fotobestand te veranderen", async (t) => {
  const origineel = PDFPage.prototype.drawImage;
  const tekenBeeld = t.mock.method(PDFPage.prototype, "drawImage", function (this: PDFPage, ...args: Parameters<typeof origineel>) {
    return origineel.apply(this, args);
  });
  const fotos = [{ ...foto(1), rotatie: 1 as const }, { ...foto(2), rotatie: 3 as const }];
  const dossier = await maakFotodossierPdfBuffer(bron, start.basis, fotos);
  const beelden = tekenBeeld.mock.calls.map(({ arguments: [beeld, plaats] }) => ({ beeld, plaats }));
  assert.equal(beelden[0].beeld.width, 960);
  assert.equal(beelden[0].beeld.height, 540);
  assert.equal(beelden[0].plaats?.rotate?.angle, -90);
  assert.equal(beelden[1].plaats?.rotate?.angle, -270);
  const afstapping = await maakAfstappingPdfBuffer(hoofding, bron, { ...start, fotos });
  for (const bytes of [dossier, afstapping]) {
    const pdf = await PDFDocument.load(bytes);
    const [staand, liggend] = pdf.getPages().slice(-2);
    assert.ok(staand.getWidth() < staand.getHeight());
    assert.ok(liggend.getWidth() > liggend.getHeight());
  }
  if (process.env.TWW_GEDRAAIDE_FOTOS_TESTUITVOER) await writeFile(process.env.TWW_GEDRAAIDE_FOTOS_TESTUITVOER, dossier);
});

test("Een los fotodossier bevat alleen de fotopagina’s en gebruikt dezelfde beeldposities als Afstapping", async (t) => {
  const origineel = PDFPage.prototype.drawImage;
  const tekenBeeld = t.mock.method(PDFPage.prototype, "drawImage", function (this: PDFPage, ...args: Parameters<typeof origineel>) {
    return origineel.apply(this, args);
  });
  const fotos = [foto(1), foto(2), foto(3), foto(4)];
  await maakAfstappingPdfBuffer(hoofding, bron, { ...start, fotos });
  const beeldposities = () => tekenBeeld.mock.calls.map(({ arguments: [, positie] }) => positie);
  const afstapping = beeldposities().slice(1); // Briefhoofd niet meetellen.
  tekenBeeld.mock.resetCalls();
  const voortgang: number[] = [];
  const bytes = await maakFotodossierPdfBuffer(bron, start.basis, fotos, (index, totaal) => {
    assert.equal(totaal, fotos.length);
    voortgang.push(index);
  });
  assert.deepEqual(beeldposities(), afstapping);
  assert.deepEqual(voortgang, [1, 2, 3, 4]);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 4);
  assert.equal(pdf.getTitle(), "Fotodossier - 02/2026/412");
  assert.deepEqual(pdf.getPages().map((blad) => blad.getWidth() > blad.getHeight()), [true, false, true, false]);
  assert.equal(maakFotodossierPdfBestandsnaam("", "Gent"), "Fotodossier Gent.pdf");
  assert.equal(maakFotodossierPdfBestandsnaam(start.basis.flow, "Gent"), "02 2026 412 Fotodossier Gent.pdf");
  await assert.rejects(maakFotodossierPdfBuffer(bron, start.basis, []), /minstens één foto/);
});

test("De bijschriftcontrole verwijst naar de eerstvolgende foto zonder omschrijving", () => {
  const fotos = [{ id: "een", omschrijving: "Keuringsplaatje" }, { id: "twee", omschrijving: " " }];
  assert.equal(ontbrekendFotobijschrift(fotos.slice(0, 1)), null);
  assert.deepEqual(ontbrekendFotobijschrift(fotos), { veldId: "foto-bijschrift-twee", melding: "Vul de omschrijving bij foto 2 in." });
});

const voorbeeldPad = process.env.TWW_AFSTAPPING_PDF_TESTUITVOER;
const fotodossierPad = process.env.TWW_FOTODOSSIER_PDF_TESTUITVOER;
if (voorbeeldPad || fotodossierPad) {
  after(async () => {
  const langeFoto = {
    ...foto(3),
    omschrijving: [
      "Test van een langere foto-omschrijving met verwijzingen naar meerdere delen van het paneel. De bedieningsknop bevindt zich naast de verlichte statusindicator en de rode pijl markeert de positie op het paneel.",
      "A is de bedieningsknop. B is de aanduiding naast de noodstop. De rode pijl wijst de relevante positie op het paneel aan.",
      "De tekst hieronder blijft volledig leesbaar, ook met meerdere zinnen onder de foto.",
    ].join("\n"),
  };
  const fotos = [foto(1), foto(2), langeFoto, foto(4)];
  if (fotodossierPad) await writeFile(fotodossierPad, await maakFotodossierPdfBuffer(bron, start.basis, fotos));
  if (!voorbeeldPad) return;
  const bytes = await maakAfstappingPdfBuffer(hoofding, bron, {
    ...start,
    aanvulling: {
      ...start.aanvulling,
      arbeidsauditoraat: { afdeling: "DENDERMONDE", naam: "Voornaam VOORBEELD" },
      werkgeverGeinformeerd: process.env.TWW_AFSTAPPING_PDF_TEST_OPEN_ACTIE !== "1",
      ondernemingen: [
        ...start.aanvulling.ondernemingen.map((onderneming) => ({ ...onderneming, kbo: "0123456749" })),
        { id: "politie", naam: "Politiezone Voorbeeld", kbo: "", contactgegevens: "", werkgeverSlachtoffer: false, andereInspectiedienst: false, andereHoedanigheid: "POLITIEZONE" },
      ],
      ontvangenDocumenten: [
        { id: "document-1", naam: "Keuringsverslag over de bediening, de onderhoudswerkzaamheden en de maatregelen voor een veilige werkpost", ondernemingId: "org-1" },
        { id: "document-2", naam: "Schets van de ongevalslocatie", ondernemingId: "politie" },
      ],
    },
    personen: [
      ...start.personen,
      { id: "persoon-2", aanspreking: "MEVROUW", naam: "", voornaam: "Voornaam", achternaam: "Voorbeeld", functie: "aanspreekpunt voor veiligheid en preventie tijdens onderhoudswerken en technische controles", ondernemingId: "org-1" },
    ],
    fotos,
  });
  await writeFile(voorbeeldPad, bytes);
  });
}
