import assert from "node:assert/strict";
import { test } from "node:test";

import type { Prisma } from "../app/generated/prisma/client";
import { normaliseerFotoOpslag } from "../lib/afstapping-foto-opslag";
import { FotovolgordeFout, geldigeFotovolgorde, schrijfLosseFotovolgorde, voegFotovolgordeSamen } from "../lib/afstapping-fotovolgorde";
import { ontbrekendFotobijschrift } from "../lib/afstapping-fotos";
import { fotodossierHref, valideerFotodossierBasis } from "../lib/fotodossier";
import { schrijfLosFotodossier } from "../lib/fotodossier-opslag";
import { maakDossierOverzicht } from "../lib/openstaande-dossiers";

const basis = { adres: "Voorbeeldstraat 1", datum: "2026-12-09", flow: "" };
const id = "00000000-0000-4000-8000-000000000001";
const fotoId = "00000000-0000-4000-8000-000000000002";
const verwijderdId = "00000000-0000-4000-8000-000000000003";
const wijziging = { id: fotoId, omschrijving: "  Bedieningspaneel ", markeringen: [{ letter: "A", x: 0.3, y: 0.4 }], pijlen: [] };

function opslag(heeftDossier: boolean, kanAanmaken: boolean) {
  const acties: { handeling: string; args: unknown }[] = [];
  const registreer = (handeling: string, count: number) => async (args: unknown) => {
    acties.push({ handeling, args });
    return { count };
  };
  const transactie = {
    afstapping: { updateMany: registreer("dossier wijzigen", Number(heeftDossier)), createMany: registreer("dossier aanmaken", Number(kanAanmaken)) },
    afstappingFoto: { updateMany: registreer("foto wijzigen", 1), deleteMany: registreer("foto verwijderen", 1) },
  } as unknown as Prisma.TransactionClient;
  return { transactie, acties };
}

test("Flownummer is optioneel; locatie en echte datum zijn verplicht", () => {
  assert.deepEqual(valideerFotodossierBasis({ ...basis, adres: ` ${basis.adres} ` }), { basis });
  assert.ok("fout" in valideerFotodossierBasis({ ...basis, adres: " " }));
  assert.ok("fout" in valideerFotodossierBasis({ ...basis, datum: "2026-02-29" }));
  assert.ok("basis" in valideerFotodossierBasis({ ...basis, datum: "2028-02-29" }));
  assert.equal(fotodossierHref(id), `/fotodossier?id=${id}`);
});

test("Losse foto’s vereisen een bijschrift en kunnen niet tegelijk gewijzigd en gewist worden", () => {
  assert.equal(normaliseerFotoOpslag([{ ...wijziging, omschrijving: undefined }], [], true), null);
  assert.ok(normaliseerFotoOpslag([{ ...wijziging, omschrijving: undefined }], [])); // Arbeidsmiddelfoto.
  assert.equal(normaliseerFotoOpslag([wijziging], [fotoId], true), null);
  assert.equal(normaliseerFotoOpslag([wijziging, wijziging], [], true), null);
  assert.equal(normaliseerFotoOpslag([{ ...wijziging, pijlen: "onbekend" }], [], true), null);
});

test("Een fotoconcept kan al worden bewaard zonder locatie of bijschrift", () => {
  const concept = { ...basis, adres: "" };
  assert.deepEqual(valideerFotodossierBasis(concept, true), { basis: concept });
  assert.ok("fout" in valideerFotodossierBasis(concept)); // PDF vereist de locatie wél.
  assert.ok("fout" in valideerFotodossierBasis({ ...concept, datum: "2026-02-29" }, true));
  assert.equal(normaliseerFotoOpslag([{ ...wijziging, omschrijving: "" }], [], true), null);
  assert.equal(normaliseerFotoOpslag([{ ...wijziging, omschrijving: " " }], [], true, true)?.fotogegevens[0].omschrijving, "");
  assert.equal(normaliseerFotoOpslag([{ ...wijziging, omschrijving: undefined }], [], true, true), null);
  assert.ok(ontbrekendFotobijschrift([{ id: fotoId, omschrijving: "" }]));
  const [kaart] = maakDossierOverzicht([], [{
    id, flow: "", gewijzigdOp: new Date(), onderneming: "", adres: "", afstappingsdatum: basis.datum,
    losFotodossier: true, verwijderdOp: null, _count: { fotos: 5 },
  }], []);
  assert.equal(kaart.naam, "Fotodossier zonder locatie");
  assert.equal(kaart.href, fotodossierHref(id));
  assert.match(kaart.details, /5 foto’s$/);
});

test("Een draaiing wordt afzonderlijk opgeslagen en ongeldige kwartslagen worden geweigerd", async () => {
  const { transactie, acties } = opslag(true, false);
  const fotoOpslag = normaliseerFotoOpslag([{ ...wijziging, rotatie: 3 }], [], true);
  assert.ok(fotoOpslag);
  assert.equal(await schrijfLosFotodossier(transactie, { id, gebruikerId: "eigenaar", aanmaken: false, basis, fotoOpslag }), true);
  assert.equal((acties[1].args as { data: { rotatie: number } }).data.rotatie, 3);
  assert.equal(normaliseerFotoOpslag([{ ...wijziging, rotatie: 4 }], [], true), null);
});

test("De zichtbare volgorde gaat voor; onbekende bewaarde foto’s blijven achteraan in hun eigen volgorde", () => {
  const bewaard = [{ id: "extra-a" }, { id: fotoId }, { id: "extra-b" }, { id: verwijderdId }];
  const extra = [bewaard[0], bewaard[2]];
  assert.deepEqual(voegFotovolgordeSamen([verwijderdId, fotoId], bewaard), {
    ids: [verwijderdId, fotoId, "extra-a", "extra-b"], extra,
  });
  assert.deepEqual(voegFotovolgordeSamen([], bewaard).extra, bewaard);
  assert.throws(() => voegFotovolgordeSamen([fotoId, "ontbreekt"], bewaard),
    (error: unknown) => error instanceof FotovolgordeFout && /^Foto 2 staat niet meer/.test(error.message));
  assert.equal(geldigeFotovolgorde([fotoId, verwijderdId]), true);
  assert.equal(geldigeFotovolgorde([fotoId, fotoId]), false);
  assert.equal(geldigeFotovolgorde(["ongeldig"]), false);
});

test("Bewaren schrijft de gekozen posities en geeft alleen metadata van extra foto’s terug", async () => {
  let wijzigingen: unknown[] = [];
  const tr = {
    afstappingFoto: {
      findMany: async () => [
        { id: verwijderdId, volgorde: 42, categorie: "DOSSIER", omschrijving: "extra", markeringen: [], pijlen: [], data: [1] },
        { id: fotoId, volgorde: 47, categorie: "DOSSIER", omschrijving: "", markeringen: [], pijlen: [] },
      ],
    },
    $executeRaw: async (_query: TemplateStringsArray, ...waarden: unknown[]) => { wijzigingen = waarden; return 2; },
  } as unknown as Prisma.TransactionClient;
  assert.deepEqual(await schrijfLosseFotovolgorde(tr, id, [fotoId]), [
    { id: verwijderdId, categorie: "DOSSIER", omschrijving: "extra", markeringen: [], pijlen: [] },
  ]);
  assert.deepEqual((wijzigingen[0] as { values: unknown[] }).values, [fotoId, 42, verwijderdId, 47]);
  assert.equal(wijzigingen[1], id);
  wijzigingen = [];
  await assert.rejects(() => schrijfLosseFotovolgorde(tr, id, ["verdwenen"]), FotovolgordeFout);
  assert.deepEqual(wijzigingen, []);
});

test("Aanmaken zet het dossiertype en bewaren gebruikt steeds eigenaar, type en actieve toestand", async () => {
  const fotoOpslag = normaliseerFotoOpslag([], [], true);
  assert.ok(fotoOpslag);
  const { transactie, acties } = opslag(false, true);
  assert.equal(await schrijfLosFotodossier(transactie, { id, gebruikerId: "eigenaar", aanmaken: true, basis, fotoOpslag }), true);
  assert.deepEqual(acties[0].args, {
    where: { id, gebruikerId: "eigenaar", losFotodossier: true, verwijderdOp: null },
    data: { adres: basis.adres, afstappingsdatum: basis.datum, flow: "" },
  });
  assert.deepEqual(acties[1].args, {
    data: { id, gebruikerId: "eigenaar", losFotodossier: true, onderneming: "", adres: basis.adres, afstappingsdatum: basis.datum, flow: "" }, skipDuplicates: true,
  });
});

test("Bij een andere eigenaar, gewoon dossier of prullenmand wordt geen foto gewijzigd", async () => {
  const fotoOpslag = normaliseerFotoOpslag([wijziging], [verwijderdId], true);
  assert.ok(fotoOpslag);
  for (const aanmaken of [false, true]) {
    const { transactie, acties } = opslag(false, false);
    assert.equal(await schrijfLosFotodossier(transactie, { id, gebruikerId: "eigenaar", aanmaken, basis, fotoOpslag }), false);
    assert.deepEqual(acties.map(({ handeling }) => handeling), aanmaken ? ["dossier wijzigen", "dossier aanmaken"] : ["dossier wijzigen"]);
  }
});

test("Opnieuw opslaan werkt op dezelfde ID en beperkt fotowijzigingen tot dat dossier", async () => {
  const fotoOpslag = normaliseerFotoOpslag([wijziging], [verwijderdId], true);
  assert.ok(fotoOpslag);
  const { transactie, acties } = opslag(true, false);
  assert.equal(await schrijfLosFotodossier(transactie, { id, gebruikerId: "eigenaar", aanmaken: true, basis, fotoOpslag }), true);
  assert.deepEqual(acties.slice(1), [
    { handeling: "foto verwijderen", args: { where: { afstappingId: id, id: { in: [verwijderdId] }, categorie: "DOSSIER" } } },
    { handeling: "foto wijzigen", args: { where: { id: fotoId, afstappingId: id, categorie: "DOSSIER" }, data: { omschrijving: "Bedieningspaneel", markeringen: wijziging.markeringen, pijlen: [] } } },
  ]);
});
