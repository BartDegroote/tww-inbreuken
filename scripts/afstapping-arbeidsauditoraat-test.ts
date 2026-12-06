import assert from "node:assert/strict";
import { test } from "node:test";

import { arbeidsauditoraatNaamopties, labelArbeidsauditoraat, valideerArbeidsauditoraat } from "../lib/afstapping-arbeidsauditoraat";

test("De twee afdelingen hebben hun officiële naam en de keuze is optioneel", () => {
  assert.equal(labelArbeidsauditoraat("GENT"), "Arbeidsauditoraat Gent – afdeling Gent");
  assert.equal(labelArbeidsauditoraat("DENDERMONDE"), "Arbeidsauditoraat Gent – afdeling Dendermonde");
  assert.deepEqual(valideerArbeidsauditoraat({ afdeling: "", naam: "" }), { keuze: { afdeling: "", naam: "" } });
  assert.ok("fout" in valideerArbeidsauditoraat({ afdeling: "BRUGGE", naam: "" }));
});

test("Nieuwe namen worden opgeschoond en ongeldige invoer wordt geweigerd", () => {
  assert.deepEqual(valideerArbeidsauditoraat({ afdeling: "GENT", naam: "  Noor  VOORBEELD  " }), {
    keuze: { afdeling: "GENT", naam: "Noor VOORBEELD" },
  });
  for (const naam of ["naam\nvervolg", "x".repeat(121), 123, null]) {
    assert.ok("fout" in valideerArbeidsauditoraat({ afdeling: "", naam }));
  }
});

test("Eline staat eerst en hergebruikte namen verschijnen niet dubbel", () => {
  assert.deepEqual(arbeidsauditoraatNaamopties([]), ["Eline BOSMAN"]);
  assert.deepEqual(arbeidsauditoraatNaamopties(["Noor VOORBEELD", "eline bosman", "Noor  Voorbeeld", "", null]), [
    "Eline BOSMAN", "Noor VOORBEELD",
  ]);
});
