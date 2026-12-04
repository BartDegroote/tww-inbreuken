import assert from "node:assert/strict";
import { test } from "node:test";

import { bepaalFotoInvoegplek, doelFotoVoorInvoegplek } from "../lib/afstapping-foto-invoegplek";
import { verplaatsDossierfoto } from "../lib/afstapping-fotos";

const vak = (left: number, top: number, breedte: number, hoogte: number) => ({
  left, right: left + breedte, top, bottom: top + hoogte,
});

test("In een brede fotolijst staat de verticale lijn precies tussen de foto’s", () => {
  const raster = vak(100, 200, 632, 180);
  const fotos = [vak(100, 200, 200, 180), vak(316, 200, 200, 180), vak(532, 200, 200, 180)];
  const tussen = { positie: 1, richting: "verticaal", x: 208, y: 8, lengte: 164 };
  for (const x of [280, 308, 332]) {
    assert.deepEqual(bepaalFotoInvoegplek(raster, fotos, x, 280), tussen);
  }
  assert.deepEqual(bepaalFotoInvoegplek(raster, fotos, 742, 280), {
    positie: 3, richting: "verticaal", x: 640, y: 8, lengte: 164,
  });
  assert.equal(bepaalFotoInvoegplek(raster, fotos, 800, 280), null);
});

test("Tussen twee rijen en onder de laatste foto kan ook worden ingevoegd", () => {
  const raster = vak(100, 200, 416, 336);
  const fotos = [vak(100, 200, 200, 180), vak(316, 200, 200, 180), vak(100, 396, 200, 140)];
  assert.deepEqual(bepaalFotoInvoegplek(raster, fotos, 360, 388), {
    positie: 2, richting: "horizontaal", x: 8, y: 188, lengte: 400,
  });
  assert.equal(bepaalFotoInvoegplek(raster, fotos, 360, 425)?.positie, 3);
  assert.deepEqual(bepaalFotoInvoegplek(raster, fotos, 220, 544), {
    positie: 3, richting: "horizontaal", x: 8, y: 344, lengte: 400,
  });
});

test("Op mobiel staat de lijn boven of onder de foto en midden in de vrije ruimte", () => {
  const raster = vak(24, 200, 300, 410);
  const fotos = [vak(24, 200, 300, 180), vak(24, 396, 300, 214)];
  assert.deepEqual(bepaalFotoInvoegplek(raster, fotos, 170, 214), {
    positie: 0, richting: "horizontaal", x: 8, y: -8, lengte: 284,
  });
  for (const y of [374, 388, 415]) {
    assert.deepEqual(bepaalFotoInvoegplek(raster, fotos, 170, y), {
      positie: 1, richting: "horizontaal", x: 8, y: 188, lengte: 284,
    });
  }
  assert.equal(bepaalFotoInvoegplek(raster, fotos, 170, 608)?.positie, 2);
  assert.equal(bepaalFotoInvoegplek(raster, fotos, 170, 660), null);
});

test("Loslaten gebruikt exact de aangeduide invoegpositie, ook aan begin en einde", () => {
  const ids = ["A", "B", "C", "D"];
  const fotos = ids.map((id) => ({ id, categorie: "DOSSIER" as const }));
  for (const bron of ids) {
    for (let positie = 0; positie <= ids.length; positie++) {
      const doel = doelFotoVoorInvoegplek(ids, bron, positie);
      const verwacht = [...ids.slice(0, positie), bron, ...ids.slice(positie)];
      const origineleIndex = ids.indexOf(bron);
      verwacht.splice(origineleIndex + (positie <= origineleIndex ? 1 : 0), 1);
      assert.deepEqual((doel ? verplaatsDossierfoto(fotos, bron, doel) : fotos).map(({ id }) => id), verwacht);
    }
  }
});
