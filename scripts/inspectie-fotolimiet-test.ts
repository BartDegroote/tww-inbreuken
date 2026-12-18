import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_FOTOS_PER_INBREUK, selecteerInbreukFotos } from "../lib/inspectie-limieten";

test("Een inbreuk kan vier foto’s ineens opnemen, maar geen vijfde", () => {
  assert.equal(MAX_FOTOS_PER_INBREUK, 4);
  assert.deepEqual(selecteerInbreukFotos(0, ["a", "b", "c", "d", "e"]), {
    toegevoegd: ["a", "b", "c", "d"], overgeslagen: 1,
  });
});

test("Na twee bewaarde foto’s passen nog twee nieuwe foto’s", () => {
  assert.deepEqual(selecteerInbreukFotos(2, { 0: "c", 1: "d", 2: "e", length: 3 }), {
    toegevoegd: ["c", "d"], overgeslagen: 1,
  });
  assert.deepEqual(selecteerInbreukFotos(4, ["e"]), {
    toegevoegd: [], overgeslagen: 1,
  });
});
