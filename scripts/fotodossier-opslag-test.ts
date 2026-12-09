import assert from "node:assert/strict";
import { test } from "node:test";

import type { Prisma } from "../app/generated/prisma/client";
import { normaliseerFotoOpslag } from "../lib/afstapping-foto-opslag";
import { fotodossierHref, valideerFotodossierBasis } from "../lib/fotodossier";
import { schrijfLosFotodossier } from "../lib/fotodossier-opslag";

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
