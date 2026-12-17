import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

import {
  PDFDict,
  PDFDocument,
  PDFName,
} from "pdf-lib";
import { leesRokenNummerplaat } from "../lib/roken-concept";

const SJABLOON_PAD = "public/sjablonen/105-roken-sjabloon.pdf";
const EXPORT_MODULE_PAD = "../lib/roken-pdf-export.ts";

function naarArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

async function voerTestUit() {
  const {
    controleerRokenPdfSjabloonIntegriteit,
    maakRokenPdfBestandsnaam,
    maakRokenPdfBuffer,
  } = await import(EXPORT_MODULE_PAD);
  const sjabloonBuffer = await readFile(SJABLOON_PAD);
  const sjabloon = naarArrayBuffer(sjabloonBuffer);
  const langeOndernemingsnaam =
    "NATIONALE MAATSCHAPPIJ DER BELGISCHE SPOORWEGEN";

  await controleerRokenPdfSjabloonIntegriteit(sjabloon);

  const gegevens = {
    onderneming: langeOndernemingsnaam,
    straatEnNummer: "Bekaertstraat 8/1",
    postcode: "8550",
    plaats: "Zwevegem",
    kboNummer: "0806496206",
    flow: "02/2026/2939",
    rapportDatum: "26/08/2026",
    vaststellingsDatum: "21/08/2026",
    werkruimte:
      "Cabine van een bestelwagen (gesloten ruimte buiten onderneming)",
    locatie: "E17 ter hoogte van Kruisem",
    tijdstip: "07u34",
    nummerplaat: "2-EDF-682",
  };
  const resultaat = await maakRokenPdfBuffer(sjabloon, gegevens);

  assert.equal(
    new TextDecoder("ascii").decode(resultaat.slice(0, 5)),
    "%PDF-",
    "De export moet een geldig PDF-bestand opleveren.",
  );

  const pdf = await PDFDocument.load(resultaat);
  assert.equal(pdf.getPageCount(), 1, "De rookbrief moet exact één pagina tellen.");
  const paginaBronnen = pdf.getPage(0).node.Resources();
  assert.ok(paginaBronnen, "De afgewerkte rookbrief moet paginabronnen bevatten.");
  const tekenobjecten = paginaBronnen.lookup(PDFName.of("XObject"), PDFDict);
  assert.equal(
    tekenobjecten.entries().length,
    1,
    "De afgewerkte rookbrief moet als één atomair tekenobject worden weergegeven.",
  );
  assert.equal(
    pdf.getTitle(),
    `Schriftelijke waarschuwing roken - ${langeOndernemingsnaam}`,
  );
  assert.equal(
    maakRokenPdfBestandsnaam("02/2026/2939", langeOndernemingsnaam),
    `02 2026 2939 105 ${langeOndernemingsnaam}.pdf`,
  );
  const voorbeeldPad = process.env.TWW_ROKEN_PDF_TESTUITVOER;
  if (voorbeeldPad) await writeFile(voorbeeldPad, resultaat);

  for (const plaatVrij of ["ABC-123", "123-ABC", "W-W-W-W-W-W-W-W"]) {
    const nummerplaat = leesRokenNummerplaat({
      voertuigType: "bestelwagen", plaatEerste: "", plaatLetters: "", plaatCijfers: "", plaatVrij,
    });
    assert.equal(nummerplaat, plaatVrij);
    const brief = await maakRokenPdfBuffer(sjabloon, { ...gegevens, nummerplaat });
    assert.equal((await PDFDocument.load(brief)).getPageCount(), 1);
    if (plaatVrij === "ABC-123" && process.env.TWW_ROKEN_OUDE_PLAAT_TESTUITVOER) {
      await writeFile(process.env.TWW_ROKEN_OUDE_PLAAT_TESTUITVOER, brief);
    }
  }
}

await voerTestUit();
