import assert from "node:assert/strict";
import { test } from "node:test";

import { maakDossierOverzicht } from "../lib/openstaande-dossiers";
import { leesRokenConceptFormulier, leesRokenNummerplaat, maakRokenLeasingmail, rokenConceptKenmerken, type RokenConceptFormulier } from "../lib/roken-concept";

const basis: RokenConceptFormulier = {
  onderneming: "", straatEnNummer: "", postcode: "", plaats: "", kboNummer: "",
  flowJaar: "2026", flowNummer: "0042", locatieType: "autosnelweg", locatieStraat: "", locatiePostcode: "", locatiePlaats: "",
  autosnelweg: "E17", autosnelwegPlaats: "Kruisem", autosnelwegPostcode: "9770", vaststellingsDatum: "2026-12-03",
  tijdstip: "07:34", voertuigType: "bestelwagen", plaatEerste: "1", plaatLetters: "ABC", plaatCijfers: "123",
};

test("Een concept kan zonder ondernemingsgegevens en bewaart de ingevulde vaststelling", () => {
  assert.deepEqual(leesRokenConceptFormulier({ ...basis, vreemdeData: "wordt niet opgeslagen" }), basis);
  assert.deepEqual(rokenConceptKenmerken(basis), { flow: "02/2026/0042", nummerplaat: "1-ABC-123" });
  assert.equal(leesRokenConceptFormulier({ ...basis, kboNummer: "0123.45" })?.kboNummer, "0123.45");
});

test("Flow en volledige nummerplaat zijn verplicht voor de leasingmail", () => {
  const zonderFlow = rokenConceptKenmerken({ ...basis, flowNummer: "" });
  const kortePlaat = rokenConceptKenmerken({ ...basis, plaatCijfers: "12" });
  assert.ok("fout" in zonderFlow && "fout" in kortePlaat);
  assert.match(zonderFlow.fout, /flownummer/);
  assert.match(kortePlaat.fout, /nummerplaat/);
  assert.deepEqual(rokenConceptKenmerken({ ...basis, voertuigType: "taxi", plaatEerste: "T", plaatLetters: "XAV", plaatCijfers: "284" }), {
    flow: "02/2026/0042", nummerplaat: "T-XAV-284",
  });
});

test("Onbekende keuzes, onmogelijke datums en te lange invoer worden geweigerd", () => {
  assert.equal(leesRokenConceptFormulier({ ...basis, locatieType: "onbekend" }), null);
  assert.equal(leesRokenConceptFormulier({ ...basis, vaststellingsDatum: "2026-02-31" }), null);
  assert.equal(leesRokenConceptFormulier({ ...basis, onderneming: "x".repeat(101) }), null);
  assert.equal(leesRokenConceptFormulier({ ...basis, straatEnNummer: "A\nB" }), null);
});

test("Een oudere nummerplaat blijft beschikbaar na opslaan en openen van een 105-concept", () => {
  for (const [invoer, verwacht] of [
    ["abc123", "ABC-123"],
    ["123 abc", "123-ABC"],
    ["ab\u00a0–\u00a00123", "AB-0123"],
    ["00123", "00123"],
    ["B-1234", "B-1234"],
    ["t-xav-284", "T-XAV-284"],
  ]) {
    const formulier = leesRokenConceptFormulier(JSON.parse(JSON.stringify({ ...basis, plaatVrij: invoer })));
    assert.ok(formulier);
    const kenmerken = rokenConceptKenmerken(formulier);
    assert.deepEqual(kenmerken, { flow: "02/2026/0042", nummerplaat: verwacht });
    assert.ok(maakRokenLeasingmail("02/2026/0042", verwacht, "Alex Voorbeeld").tekst.includes(`nummerplaat ${verwacht} op naam`));
  }
});

test("Vrije plaatinvoer vervangt de gesplitste velden alleen als die invoer geldig is", () => {
  for (const plaatVrij of ["", "A", "A-12345678", "A--123", "AB/123", "AB\n123"]) {
    assert.equal(leesRokenNummerplaat({ ...basis, plaatVrij }), null);
    assert.ok("fout" in rokenConceptKenmerken({ ...basis, plaatVrij }));
  }
  assert.equal(leesRokenConceptFormulier({ ...basis, plaatVrij: 123 }), null);
  assert.equal(leesRokenConceptFormulier({ ...basis, plaatVrij: "A".repeat(25) }), null);
  assert.equal(leesRokenNummerplaat(basis), "1-ABC-123");
});

test("Flownummer staat vooraan in het onderwerp en de nummerplaat staat alleen in de mailtekst", () => {
  const mail = maakRokenLeasingmail("02/2026/0042", "1-ABC-123", "Alex Voorbeeld");
  assert.equal(mail.onderwerp, "02/2026/0042 – Vraag om identificatie leasingnemer");
  assert.match(mail.tekst, /^Geachte heer, mevrouw,/);
  assert.match(mail.tekst, /nummerplaat 1-ABC-123 op naam van uw onderneming/);
  assert.match(mail.tekst, /maatschappelijke benaming en het ondernemingsnummer/);
  assert.match(mail.tekst, /Daarnaast ontvang ik graag het merk en type van het voertuig\./);
  assert.match(mail.tekst, /artikel 25 van het Sociaal Strafwetboek/);
  assert.match(mail.tekst, /Met vriendelijke groeten,\nAlex Voorbeeld$/);
  assert.doesNotMatch(mail.tekst, /\[nummerplaat\]/);
});

test("Het overzicht mengt de vier dossiertypes en linkt naar het bijbehorende formulier", () => {
  const flow = "02/2026/0042";
  const dossiers = maakDossierOverzicht(
    [{ id: "controle-1", flow, onderneming: "Voorbeeld", inspectiedatum: "2026-12-01", gewijzigdOp: new Date("2026-12-01"), _count: { inbreuken: 1 } }],
    [
      { id: "afstap-1", flow, onderneming: "Voorbeeld", adres: "Straat 1", afstappingsdatum: "2026-12-02", gewijzigdOp: new Date("2026-12-02"), losFotodossier: false, verwijderdOp: null, _count: { fotos: 3 } },
      { id: "foto-1", flow: "", onderneming: "", adres: "Straat 2", afstappingsdatum: "2026-12-03", gewijzigdOp: new Date("2026-12-03"), losFotodossier: true, verwijderdOp: null, _count: { fotos: 2 } },
    ],
    [{ id: "roken-1", flow, nummerplaat: "1-ABC-123", gewijzigdOp: new Date("2026-12-04") }],
  );
  assert.deepEqual(dossiers.map(({ type, href }) => [type, href]), [
    ["105 - roken", "/105-roken?concept=roken-1"],
    ["Fotodossier", "/fotodossier?id=foto-1"],
    ["Afstapping", "/afstapping/uitvoeren?id=afstap-1"],
    ["Inspectie", "/inspecties/uitvoeren?id=controle-1"],
  ]);
  assert.equal(dossiers[0].naam, "1-ABC-123");
  assert.equal(dossiers[1].naam, "Straat 2");
  assert.equal(dossiers[1].details, "03/12/2026 · 2 foto’s");
  assert.equal(dossiers[3].details, "01/12/2026 · 1 inbreuk");
});

test("De gezamenlijke prullenmand behoudt de verwijdertijd van afstappingen en fotodossiers", () => {
  const verwijderdOp = new Date("2026-12-19T13:15:00.000Z");
  const gegevens = {
    flow: "02/2026/0042", onderneming: "Voorbeeld", adres: "Straat 1", afstappingsdatum: "2026-12-18",
    gewijzigdOp: verwijderdOp, verwijderdOp, _count: { fotos: 1 },
  };
  const dossiers = maakDossierOverzicht([], [
    { ...gegevens, id: "afstap-test", losFotodossier: false },
    { ...gegevens, id: "foto-test", losFotodossier: true },
  ], []);
  assert.deepEqual(dossiers.map(({ type, verwijderdOp }) => [type, verwijderdOp]), [
    ["Afstapping", verwijderdOp.toISOString()],
    ["Fotodossier", verwijderdOp.toISOString()],
  ]);
});
