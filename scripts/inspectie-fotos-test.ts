import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { test } from "node:test";

import { Packer } from "docx";
import JSZip from "jszip";

import { draaiFotoPunt, fotoPdfPlaats, gedraaideFotoMaat } from "../lib/foto-rotatie";
import { bewaardeInspectieFotoPosities, leesInspectieFotoUpload, verplaatsInspectieFoto } from "../lib/inspectie-fotos";
import { maakWordDocument } from "../lib/word-export";

test("Nieuwe én bewaarde foto’s houden bij herschikken hun gekozen positie", () => {
  const begin = [{ id: "oud1", url: "/oud1" }, { id: "nieuw" }, { id: "oud2", url: "/oud2" }];
  const volgorde = verplaatsInspectieFoto(begin, "nieuw", "oud1");
  assert.deepEqual(volgorde.map(({ id }) => id), ["nieuw", "oud1", "oud2"]);
  assert.deepEqual(bewaardeInspectieFotoPosities(volgorde), [{ id: "oud1", volgorde: 1 }, { id: "oud2", volgorde: 2 }]);
  assert.equal(verplaatsInspectieFoto(volgorde, "ontbreekt", "oud1"), volgorde);
  assert.equal(begin[0].id, "oud1");
});

test("Posities zijn begrensd; een bewerkte foto kan op hetzelfde ID worden opgeslagen", () => {
  const data = new FormData();
  assert.deepEqual(leesInspectieFotoUpload(data, 4), { fotoId: null, volgorde: undefined });
  data.set("fotoId", "bestaand");
  data.set("volgorde", "3");
  assert.deepEqual(leesInspectieFotoUpload(data, 4), { fotoId: "bestaand", volgorde: 3 });
  assert.equal(leesInspectieFotoUpload(data, 2), null);
  data.set("volgorde", "-1");
  assert.equal(leesInspectieFotoUpload(data, 4), null);
});

test("Draaien verwisselt afmetingen, verplaatst pijlen mee en is omkeerbaar", () => {
  const punt = { x: 90, y: 30 };
  const naDraai = draaiFotoPunt(punt, 120, 80, true);
  assert.deepEqual(naDraai, { x: 50, y: 90 });
  assert.deepEqual(draaiFotoPunt(naDraai, 80, 120, false), punt);
  assert.deepEqual(gedraaideFotoMaat(120, 80, 3), { breedte: 80, hoogte: 120 });
  assert.deepEqual(fotoPdfPlaats(20, 40, 80, 120, 1), { x: 20, y: 160, width: 120, height: 80, hoek: -90 });
});

test("Word toont de herschikte reeks in twee rijen en gebruikt de gedraaide beeldverhouding", async () => {
  const data = new Uint8Array(Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAALklEQVR42u3NMQEAMAgAIF0Ve5nSgIvg6QMFyOqJCy+OiMVisVgsFovFYrF49wHTKwFxuzAm7gAAAABJRU5ErkJggg==",
    "base64",
  ));
  const eerste = { id: "een", naam: "Eerste.png", data, breedte: 400, hoogte: 300 };
  const tweede = { ...eerste, id: "twee", naam: "Tweede.png", ...gedraaideFotoMaat(400, 300, 1) };
  const derde = { ...eerste, id: "drie", naam: "Derde.png" };
  const fotos = verplaatsInspectieFoto([eerste, tweede, derde], "twee", "een");
  const bytes = await Packer.toBuffer(maakWordDocument({
    onderneming: "Voorbeeldonderneming", adres: "Voorbeeldstraat 1", inspectiedatum: "2026-12-22",
    inspecteur: "Inspecteur Voorbeeld", flow: "02/2026/1",
    inbreuken: [{ inbreukType: "STANDAARD", beschrijving: "Voorbeeldinbreuk", inCasu: "Bij de inspectie", fotos,
      toelichting: "", aanvulling: "", wettelijkeVerwijzing: "Voorbeeldverwijzing." }],
  }));
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file("word/document.xml")?.async("string");
  assert.ok(xml);
  const rijen = Array.from(xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g), ([rij]) => rij)
    .filter((rij) => rij.includes("<wp:inline"));
  assert.equal(rijen.length, 2);
  assert.ok(rijen[0].indexOf("Tweede.png") < rijen[0].indexOf("Eerste.png") && rijen[0].includes("Tweede.png"));
  assert.match(rijen[1], /Derde\.png/);
  const verhoudingen = Array.from(rijen[0].matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g), ([, x, y]) => Number(x) / Number(y));
  assert.equal(verhoudingen.length, 2);
  assert.ok(verhoudingen[0] < 1 && verhoudingen[1] > 1);
  if (process.env.TWW_FOTO_WORD_TESTUITVOER) await writeFile(process.env.TWW_FOTO_WORD_TESTUITVOER, bytes);
});
