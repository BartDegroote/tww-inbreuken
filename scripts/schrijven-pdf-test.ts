import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { PDFDocument, PDFName, PDFPage } from "pdf-lib";

import { maakSchrijvenBestandsnaam, normaliseerSchrijven, schrijvenDatum, schrijvenKenmerk } from "../lib/opstellen-schrijven";
import { maakSchrijvenPdfBuffer } from "../lib/schrijven-pdf";
import { maakWordBestandsnaam } from "../lib/word-export";
import { briefTekst, type BriefAlinea } from "../lib/brief-inhoud";

const brief = {
  onderneming: "Voorbeeldonderneming NV",
  persoon: "Mevrouw Sam Voorbeeld",
  straat: "Voorbeeldstraat",
  huisnummer: "10 bus 2",
  postcode: "9000",
  plaats: "Gent",
  brieftype: "202",
  onderwerp: "Aanvraag aanvullende informatie",
  inhoud: "Geachte mevrouw Voorbeeld,\n\nGraag ontvang ik de meest recente versie van de documenten die we tijdens het gesprek hebben besproken. Kunt u ook bevestigen wie ik bij vragen kan contacteren?\n\nBij voorbaat dank voor uw medewerking.",
};
const hoofding = await readFile("public/sjablonen/516-afstapping-hoofding.png");
const bron = await readFile("public/sjablonen/105-roken-sjabloon.pdf");
const testmap = process.env.TWW_SCHRIJVEN_TESTMAP;
const opgemaaktOp = new Date("2026-12-31T23:15:00Z");

test("Een brief bevat een vet onderwerp, het adresblok en een ondertekening maar geen 105-inhoud", async (t) => {
  const origineel = PDFPage.prototype.drawText;
  const tekenTekst = t.mock.method(PDFPage.prototype, "drawText", function (this: PDFPage, ...args: Parameters<typeof origineel>) {
    return origineel.apply(this, args);
  });
  const bytes = await maakSchrijvenPdfBuffer(hoofding, bron, brief, opgemaaktOp);
  const paginas = await PDFDocument.load(bytes);
  assert.equal(paginas.getPageCount(), 1);
  assert.equal(paginas.catalog.get(PDFName.of("AcroForm")), undefined);
  assert.equal(paginas.getPage(0).node.Annots()?.size() ?? 0, 0);
  assert.equal(paginas.getPage(0).node.Resources()?.has(PDFName.of("XObject")), true);
  const getekend = tekenTekst.mock.calls.map(({ arguments: args }) => args);
  assert.deepEqual(getekend.slice(0, 4).map(([tekst]) => tekst), [
    brief.onderneming, brief.persoon, "Voorbeeldstraat 10 bus 2", "9000 Gent",
  ]);
  const [, onderwerp] = getekend.find(([tekst]) => tekst === `Betreft: ${brief.onderwerp}`)!;
  assert.match(onderwerp?.font?.name ?? "", /bold/i);
  const [, groet] = getekend.find(([tekst]) => tekst === "Met hoogachting,")!;
  const [, naam] = getekend.find(([tekst]) => tekst === "Bart Degroote,")!;
  const [, functie] = getekend.find(([tekst]) => tekst === "Sociaal inspecteur")!;
  assert.equal((groet?.y ?? 0) - (naam?.y ?? 0), 48.5);
  assert.equal((naam?.y ?? 0) - (functie?.y ?? 0), 14);
  const laatsteTekst = getekend.map(([tekst]) => tekst).join(" ");
  assert.match(laatsteTekst, /Bart Degroote, Sociaal inspecteur/);
  assert.match(laatsteTekst, /Gent, 01\/01\/2027/);
  assert.doesNotMatch(laatsteTekst, /Ons kenmerk/);
  assert.doesNotMatch(laatsteTekst, /rookverbod|Schriftelijke waarschuwing|Nummerplaat|\*\*\*/i);
  assert.equal(maakSchrijvenBestandsnaam(brief), "202 VOORBEELDONDERNEMING NV.pdf");
  if (testmap) await writeFile(join(testmap, "testbrief.pdf"), bytes);
});

test("Ons kenmerk heeft het 105-formaat en staat naast de automatische Brusselse datum", async (t) => {
  const origineel = PDFPage.prototype.drawText;
  const tekenTekst = t.mock.method(PDFPage.prototype, "drawText", function (this: PDFPage, ...args: Parameters<typeof origineel>) {
    return origineel.apply(this, args);
  });
  assert.equal(schrijvenKenmerk("2026", ""), "");
  assert.equal(schrijvenKenmerk("", ""), "");
  assert.equal(schrijvenKenmerk("2026", "000042"), "02/2026/000042");
  assert.throws(() => schrijvenKenmerk("206", "42"), /Ons kenmerk/);
  assert.throws(() => schrijvenKenmerk("2026", "123456789"), /Ons kenmerk/);
  assert.equal(schrijvenDatum(new Date("2026-12-31T22:59:00Z")), "31/12/2026");
  const flow = schrijvenKenmerk("2026", "000042");
  const bytes = await maakSchrijvenPdfBuffer(hoofding, bron, { ...brief, flow }, opgemaaktOp);
  const getekend = tekenTekst.mock.calls.map(({ arguments: args }) => args);
  const [, kenmerk] = getekend.find(([tekst]) => tekst === "Ons kenmerk:")!;
  const [, referentie] = getekend.find(([tekst]) => tekst === flow)!;
  const [, datum] = getekend.find(([tekst]) => tekst === "01/01/2027")!;
  assert.equal(kenmerk?.x, referentie?.x);
  assert.equal(referentie?.y, datum?.y);
  assert.ok(datum!.x! > kenmerk!.x!);
  assert.equal(kenmerk?.x, 354.5);
  assert.equal(datum?.x, 488.4);
  assert.equal(datum?.size, 7);
  assert.ok(Math.abs((841.89 - (referentie?.y ?? 0)) - 265.9) < 0.001);
  assert.equal(maakSchrijvenBestandsnaam({ ...brief, flow }), "02 2026 000042 202 VOORBEELDONDERNEMING NV.pdf");
  if (testmap) await writeFile(join(testmap, "testbrief-kenmerk.pdf"), bytes);
});

test("Een lange brief loopt door en eindigt met één ondertekening op de laatste pagina", async (t) => {
  const origineel = PDFPage.prototype.drawText;
  const calls: { pagina: PDFPage; tekst: string; y?: number }[] = [];
  t.mock.method(PDFPage.prototype, "drawText", function (this: PDFPage, ...args: Parameters<typeof origineel>) {
    calls.push({ pagina: this, tekst: args[0], y: args[1]?.y });
    return origineel.apply(this, args);
  });
  const inhoud = Array.from({ length: 60 }, (_, index) => `Voorbeeldregel ${index + 1} met een toelichting.`).join("\n");
  const bytes = await maakSchrijvenPdfBuffer(hoofding, bron, { ...brief, persoon: "", inhoud });
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 2);
  assert.deepEqual(calls.filter(({ tekst }) => tekst.startsWith("Voorbeeldregel")).map(({ tekst }) => tekst), inhoud.split("\n"));
  const namen = calls.filter(({ tekst }) => tekst === "Bart Degroote,");
  assert.equal(namen.length, 1);
  assert.equal(namen[0].pagina, calls.find(({ tekst }) => tekst.startsWith("Voorbeeldregel 60"))?.pagina);
  assert.ok(calls.every(({ y }) => y !== undefined && y >= 35));
  if (testmap) await writeFile(join(testmap, "testbrief-lang.pdf"), bytes);
});

test("Lege verplichte velden worden gemeld; alineas blijven behouden", async () => {
  assert.equal(normaliseerSchrijven({ ...brief, inhoud: "  Eerste zin.\r\n\r\nTweede zin. " }).inhoud, "Eerste zin.\n\nTweede zin.");
  await assert.rejects(maakSchrijvenPdfBuffer(hoofding, bron, { ...brief, onderwerp: " " }), /onderwerp/);
  await assert.rejects(maakSchrijvenPdfBuffer(hoofding, bron, { ...brief, postcode: "" }), /adres/);
});

test("Brief en Word-export gebruiken dezelfde veilige bestandsonderdelen, met hun eigen productnummer", () => {
  const gegevens = { flow: "02/2026/42", onderneming: "Naam/Met:Tekens. ", brieftype: "202" };
  assert.equal(maakWordBestandsnaam(gegevens), "02 2026 42 105 NAAM MET TEKENS - Inbreuken.docx");
  assert.equal(maakSchrijvenBestandsnaam(gegevens), "02 2026 42 202 NAAM MET TEKENS.pdf");
  assert.throws(() => maakSchrijvenBestandsnaam({ ...gegevens, brieftype: "105" }), /brieftype/);
});

test("Briefexport tekent vet, donkergrijs, opsommingen en foto’s vóór de ondertekening", async (t) => {
  const tekenTekst = t.mock.method(PDFPage.prototype, "drawText");
  const tekenFoto = t.mock.method(PDFPage.prototype, "drawImage");
  const alineas: BriefAlinea[] = [
    { segmenten: [{ tekst: "Normale tekst, " }, { tekst: "vet", vet: true }, { tekst: " en " }, { tekst: "donkergrijs", grijs: true }, { tekst: "." }] },
    { segmenten: [] },
    { opsomming: "punt", segmenten: [{ tekst: "Dit is een punt." }] },
    { opsomming: 1, segmenten: [{ tekst: "Eerste verzoek. " + "Ruimte voor een langere tekst. ".repeat(5) }] },
    { opsomming: 2, segmenten: [{ tekst: "Tweede verzoek." }] },
  ];
  const data = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAALklEQVR42u3NMQEAMAgAIF0Ve5nSgIvg6QMFyOqJCy+OiMVisVgsFovFYrF49wHTKwFxuzAm7gAAAABJRU5ErkJggg==",
    "base64",
  );
  const fotos = Array.from({ length: 3 }, () => ({ type: "png" as const, data }));
  const bytes = await maakSchrijvenPdfBuffer(hoofding, bron, { ...brief, inhoud: briefTekst(alineas) }, opgemaaktOp, { alineas, fotos });
  const woorden = tekenTekst.mock.calls;
  const tekst = (waarde: string) => woorden.find(({ arguments: [regel] }) => regel === waarde);
  assert.doesNotMatch(tekst("Normale tekst, ")?.arguments[1]?.font?.name ?? "", /bold/i);
  assert.match(tekst("vet")?.arguments[1]?.font?.name ?? "", /bold/i);
  assert.deepEqual(tekst("donkergrijs")?.arguments[1]?.color, { type: "RGB", red: 71 / 255, green: 85 / 255, blue: 105 / 255 });
  assert.equal(woorden.filter(({ arguments: [regel] }) => regel === "1.").length, 1);
  assert.ok(tekst("•") && tekst("2."));
  const beelden = tekenFoto.mock.calls.slice(1);
  assert.equal(beelden.length, 3);
  const [links, rechts, laatste] = beelden.map(({ arguments: [, positie] }) => positie);
  assert.equal(links?.y, rechts?.y);
  assert.ok((rechts?.x ?? 0) > (links?.x ?? 0));
  assert.equal(beelden[2].this, tekst("Bart Degroote,")?.this);
  assert.ok((laatste?.y ?? 0) > (tekst("Met hoogachting,")?.arguments[1]?.y ?? 0));
  if (testmap) await writeFile(join(testmap, "testbrief-opmaak.pdf"), bytes);
});
