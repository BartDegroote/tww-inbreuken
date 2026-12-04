import assert from "node:assert/strict";
import { test } from "node:test";

import { leesAfstappingDocumenten, MAX_AFSTAPPING_DOCUMENTEN, valideerAfstappingDocumenten } from "../lib/afstapping-documenten";
import { isAfstappingFotobestand, leesFotoMarkeringen, leesFotoPijl, leesFotoPijlen, verplaatsDossierfoto } from "../lib/afstapping-fotos";
import {
  leesAfstappingOndernemingen, valideerAfstappingOndernemingen, type AfstappingOnderneming,
} from "../lib/afstapping-ondernemingen";
import { formatteerNaamVoorAfstappingExport, leesAfstappingPersonen, valideerAfstappingPersonen } from "../lib/afstapping-personen";
import { formatteerKboNummer } from "../lib/kbo-nummer";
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
  kbo: formatteerKboNummer(kbo),
  contactgegevens: "",
  werkgeverSlachtoffer: true,
  andereInspectiedienst: false,
  andereHoedanigheid: "AANNEMER",
};

test("KBO-nummers krijgen overal dezelfde punten en behouden hun voorloopnul", () => {
  for (const invoer of ["0123456789", "0123.456.789", "0123 456 789"]) {
    assert.equal(formatteerKboNummer(invoer), "0123.456.789");
  }
  assert.equal(formatteerKboNummer("012345"), "0123.45");
  assert.equal(formatteerKboNummer(""), "");
});

test("Alleen een andere inspectiedienst mag zonder KBO en zonder tweede hoedanigheid worden toegevoegd", () => {
  const politie = {
    ...bedrijf, id: "politie", naam: "Politie", kbo: "", werkgeverSlachtoffer: false,
    andereInspectiedienst: true, andereHoedanigheid: "",
  } satisfies AfstappingOnderneming;
  const tweede = { ...politie, id: "controle", naam: "Inspectiedienst 2" };
  assert.deepEqual(valideerAfstappingOndernemingen([politie, tweede]), { ondernemingen: [politie, tweede] });
  assert.ok("fout" in valideerAfstappingOndernemingen([{ ...politie, andereInspectiedienst: false }]));
  assert.ok("fout" in valideerAfstappingOndernemingen([{ ...politie, kbo: "0123" }]));
  assert.ok("fout" in valideerAfstappingOndernemingen([{ ...politie, naam: "" }]));
  const eerder = { ...bedrijf, andereInspectiedienst: undefined };
  assert.deepEqual(leesAfstappingOndernemingen([eerder]), [bedrijf]);
});

test("Ontvangen documenten verwijzen uitsluitend naar een onderneming uit het dossier", () => {
  const ids = new Set([bedrijf.id]);
  const document = { id: "document-1", naam: " Keuringsverslag ", ondernemingId: bedrijf.id };
  assert.deepEqual(valideerAfstappingDocumenten([document], ids), {
    documenten: [{ ...document, naam: "Keuringsverslag" }],
  });
  assert.ok("fout" in valideerAfstappingDocumenten([document], new Set()));
  assert.ok("fout" in valideerAfstappingDocumenten([document, document], ids));
  assert.ok("fout" in valideerAfstappingDocumenten([{ ...document, naam: "" }], ids));
  assert.deepEqual(valideerAfstappingDocumenten([{ ...document, naam: "", ondernemingId: "" }], ids), { documenten: [] });
  assert.deepEqual(leesAfstappingDocumenten([document, null]), [document]);
});

test("Alleen een te lange documentenlijst krijgt de melding over de limiet", () => {
  const ids = new Set([bedrijf.id]);
  const documenten = Array.from({ length: MAX_AFSTAPPING_DOCUMENTEN + 1 }, (_, index) => ({
    id: `document-${index}`, naam: "Keuringsverslag", ondernemingId: bedrijf.id,
  }));
  assert.ok("documenten" in valideerAfstappingDocumenten(documenten.slice(1), ids));
  assert.deepEqual(valideerAfstappingDocumenten(documenten, ids), {
    fout: `Je kunt maximaal ${MAX_AFSTAPPING_DOCUMENTEN} ontvangen documenten noteren.`,
  });
  assert.deepEqual(valideerAfstappingDocumenten(undefined, ids), { fout: "Controleer de lijst met ontvangen documenten." });
});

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

test("Een onderneming heeft geen adres meer nodig; een oud adres blijft behouden", () => {
  assert.deepEqual(valideerAfstappingOndernemingen([bedrijf]), { ondernemingen: [{ ...bedrijf, kbo }] });
  const bestaand = { ...bedrijf, zetelAdres: "Voorbeeldstraat 1, 9000 Gent" };
  assert.deepEqual(valideerAfstappingOndernemingen([bestaand]), { ondernemingen: [{ ...bestaand, kbo }] });
});

test("Een gesleepte foto wordt herkend zonder dat andere bestanden mee worden toegevoegd", () => {
  assert.equal(isAfstappingFotobestand({ name: "test.JPG", type: "image/jpeg", size: 10 }), true);
  assert.equal(isAfstappingFotobestand({ name: "test.HEIC", type: "", size: 10 }), true);
  assert.equal(isAfstappingFotobestand({ name: "test.JPG", type: "application/pdf", size: 10 }), false);
  assert.equal(isAfstappingFotobestand({ name: "Testmap", type: "", size: 0 }), false);
  assert.equal(isAfstappingFotobestand({ name: "test.svg", type: "image/svg+xml", size: 10 }), false);
});

test("Een pijl houdt richting en wijst alleen op een geldig punt in de foto", () => {
  const pijl = { begin: { x: 0.1, y: 0.1 }, einde: { x: 0.7, y: 0.8 } };
  assert.deepEqual(leesFotoPijl(pijl), pijl);
  assert.equal(leesFotoPijl({ begin: pijl.begin, einde: pijl.begin }), null);
  assert.equal(leesFotoPijl({ ...pijl, einde: { x: 1.1, y: 0.4 } }), null);
  assert.equal(leesFotoPijl({}), null);
  assert.deepEqual(leesFotoPijlen([pijl, pijl]), [pijl, pijl]);
  assert.deepEqual(leesFotoPijlen([]), []);
  assert.equal(leesFotoPijlen(Array(51).fill(pijl)), null);
});

test("Bij het herordenen blijven arbeidsmiddelfoto’s staan en gegevens bij de juiste dossierfoto", () => {
  const fotos = [
    { id: "foto1", categorie: "DOSSIER", omschrijving: "Eerste" },
    { id: "machine", categorie: "ARBEIDSMIDDEL", omschrijving: "" },
    { id: "foto2", categorie: "DOSSIER", omschrijving: "Tweede" },
    { id: "foto3", categorie: "DOSSIER", omschrijving: "Derde" },
  ] as const;
  const origineel = [...fotos];
  const verplaatst = verplaatsDossierfoto(origineel, "foto1", "foto3");
  assert.deepEqual(verplaatst, [fotos[2], fotos[1], fotos[3], fotos[0]]);
  assert.equal(verplaatst[3], fotos[0]);
  assert.deepEqual(verplaatsDossierfoto(verplaatst, "foto1", "foto2"), fotos);
  assert.equal(verplaatsDossierfoto(origineel, "foto1", "machine"), origineel);
  assert.equal(verplaatsDossierfoto(origineel, "foto1", "foto1"), origineel);
});
