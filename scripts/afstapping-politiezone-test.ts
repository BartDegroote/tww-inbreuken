import assert from "node:assert/strict";
import { test } from "node:test";

import { ANDERE_HOEDANIGHEDEN, leesAfstappingOndernemingen, valideerAfstappingOndernemingen, type AfstappingOnderneming } from "../lib/afstapping-ondernemingen";

const zone: AfstappingOnderneming = {
  id: "zone-test", naam: "Politiezone Voorbeeld", kbo: "", contactgegevens: "",
  werkgeverSlachtoffer: false, andereInspectiedienst: false, andereHoedanigheid: "POLITIEZONE",
};

test("Politiezone is een eigen hoedanigheid en blijft ook zonder KBO bewaard", () => {
  assert.ok(ANDERE_HOEDANIGHEDEN.some(([code, label]) => code === "POLITIEZONE" && label === "Politiezone"));
  assert.deepEqual(valideerAfstappingOndernemingen([zone]), { ondernemingen: [zone] });
  assert.deepEqual(leesAfstappingOndernemingen([zone]), [zone]);
  assert.ok("fout" in valideerAfstappingOndernemingen([{ ...zone, kbo: "0123" }]));
  assert.ok("fout" in valideerAfstappingOndernemingen([{ ...zone, andereHoedanigheid: "AANNEMER" }]));
});
