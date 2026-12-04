import assert from "node:assert/strict";
import { test } from "node:test";

import type { Prisma } from "../app/generated/prisma/client";
import { verwerkAfstappingPrullenmand } from "../lib/afstapping-prullenmand";

const identiteit = { id: "dossier-test-1", gebruikerId: "inspecteur-test-1" };

function testDatabank() {
  const updates: Prisma.AfstappingUpdateManyArgs[] = [];
  const databank = {
    afstapping: {
      async updateMany(args: Prisma.AfstappingUpdateManyArgs) {
        updates.push(args);
        return { count: 1 };
      },
    },
  } as unknown as Pick<Prisma.TransactionClient, "afstapping">;
  return { databank, updates };
}

test("Naar prullenmand wist het RRN in dezelfde update en laat de andere gegevens staan", async () => {
  const { databank, updates } = testDatabank();
  assert.deepEqual(await verwerkAfstappingPrullenmand(databank, identiteit.gebruikerId, identiteit.id, { soort: "verplaats" }), { gelukt: true });
  assert.equal(updates.length, 1);
  const [update] = updates;
  assert.deepEqual(update.where, { ...identiteit, verwijderdOp: null });
  assert.ok(update.data.verwijderdOp instanceof Date);
  assert.deepEqual(update.data, { verwijderdOp: update.data.verwijderdOp, slachtofferRrnVersleuteld: null });
});

test("Een oudere afstapping uit de prullenmand komt terug zonder bewaard RRN", async () => {
  const { databank, updates } = testDatabank();
  const verwijderdOp = "2026-12-01T10:00:00.000Z";
  assert.deepEqual(await verwerkAfstappingPrullenmand(databank, identiteit.gebruikerId, identiteit.id, { soort: "herstel", verwijderdOp }), { gelukt: true });
  assert.deepEqual(updates, [{
    where: { ...identiteit, verwijderdOp: new Date(verwijderdOp) },
    data: { verwijderdOp: null, slachtofferRrnVersleuteld: null },
  }]);
});
