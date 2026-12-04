import assert from "node:assert/strict";
import { test } from "node:test";

import { leesFotoMarkeringen } from "../lib/afstapping-fotos";
import { formatteerAfstappingKbo, valideerAfstappingOndernemingen, type AfstappingOnderneming } from "../lib/afstapping-ondernemingen";
import { formatteerNaamVoorAfstappingExport, leesAfstappingPersonen, valideerAfstappingPersonen } from "../lib/afstapping-personen";
import { formatteerRrn, normaliseerRrn } from "../lib/rijksregisternummer";

test("RRN-opmaak en controle werken voor beide eeuwnotaties", () => {
  const basis = "000000123";
  for (const prefix of ["", "2"]) {
    const cijfers = basis + String(97 - Number(prefix + basis) % 97).padStart(2, "0");
    const opgemaakt = formatteerRrn(cijfers);
    assert.match(opgemaakt, /^00\.00\.00-123\.\d{2}$/);
    assert.equal(normaliseerRrn(opgemaakt), cijfers);
  }
  assert.equal(formatteerRrn("00.00.00-1"), "00.00.00-1");
  assert.equal(normaliseerRrn("00000012300"), null);
  assert.equal(normaliseerRrn("00.00.00-123"), null);
  assert.equal(normaliseerRrn("00.00.00-123.251"), null);
});

const kboBasis = "10000000";
const kbo = kboBasis + String(97 - Number(kboBasis) % 97).padStart(2, "0");
const bedrijf: AfstappingOnderneming = {
  id: "onderneming-test",
  naam: "Testonderneming",
  zetelAdres: "Voorbeeldstraat 1",
  kbo: formatteerAfstappingKbo(kbo),
  contactgegevens: "",
  werkgeverSlachtoffer: true,
  andereHoedanigheid: "AANNEMER",
};

test("Werkgever slachtoffer kan ook aannemer zijn; contactgegevens zijn optioneel", () => {
  assert.deepEqual(valideerAfstappingOndernemingen([bedrijf]), { ondernemingen: [{ ...bedrijf, kbo }] });
  assert.ok("fout" in valideerAfstappingOndernemingen([{ ...bedrijf, werkgeverSlachtoffer: false, andereHoedanigheid: "" }]));
  assert.ok("fout" in valideerAfstappingOndernemingen([bedrijf, { ...bedrijf, id: "andere-test" }]));
});

test("Een persoon kan aan een onderneming uit het dossier worden gekoppeld", () => {
  const [persoon] = leesAfstappingPersonen([{ aanspreking: "HEER", voornaam: "Rik", achternaam: "Van Test", functie: "productiemanager", ondernemingId: bedrijf.id }]);
  assert.ok("personen" in valideerAfstappingPersonen([persoon], new Set([bedrijf.id])));
  assert.ok("fout" in valideerAfstappingPersonen([persoon], new Set()));
  assert.equal(formatteerNaamVoorAfstappingExport(persoon), "Rik VAN TEST");
  const [bestaand] = leesAfstappingPersonen([{ aanspreking: "MEVROUW", naam: "Bestaande naam", functie: "HR-manager" }]);
  assert.ok("personen" in valideerAfstappingPersonen([bestaand], new Set()));
  assert.equal(formatteerNaamVoorAfstappingExport(bestaand), "Bestaande naam");
});

test("Iedere fotomarkering heeft een unieke letter A–F en relatieve coördinaten", () => {
  const eerste = { letter: "A", x: 0.3, y: 0.65 };
  const laatste = { letter: "F", x: 0, y: 1 };
  assert.deepEqual(leesFotoMarkeringen([laatste, eerste]), [eerste, laatste]);
  assert.equal(leesFotoMarkeringen([eerste, { ...eerste, x: 0.7 }]), null);
  assert.equal(leesFotoMarkeringen([{ ...eerste, letter: "G" }]), null);
  assert.equal(leesFotoMarkeringen([{ ...eerste, x: -0.01 }]), null);
  assert.equal(leesFotoMarkeringen([{ ...eerste, y: Number.NaN }]), null);
});
