import assert from "node:assert/strict";
import { test } from "node:test";

import { briefTekst, leesBriefAlineas } from "../lib/brief-inhoud";
import { maakBriefRegels } from "../lib/brief-tekstregels";

type TestKnoop = { nodeType: number; tagName?: string; textContent?: string; parentElement?: TestKnoop; nextSibling?: TestKnoop };
const tekst = (textContent: string): TestKnoop => ({ nodeType: 3, textContent });
function element(tag: string, attrs: Record<string, string>, ...kinderen: TestKnoop[]) {
  const resultaat = {
    nodeType: 1, tagName: tag, style: { fontWeight: attrs.weight ?? "", color: attrs.styleColor ?? "" },
    getAttribute: (naam: string) => attrs[naam] ?? null,
    children: kinderen.filter(({ nodeType }) => nodeType === 1), childNodes: kinderen,
  };
  kinderen.forEach((kind, index) => {
    kind.parentElement = resultaat;
    kind.nextSibling = kinderen[index + 1];
  });
  return resultaat;
}

test("Normale tekst, vet, grijs en lege regels worden apart gelezen zonder HTML naar de export door te geven", () => {
  const editor = element("DIV", {},
    tekst("Gewoon "), element("B", {}, tekst("vet")), tekst(" en "),
    element("FONT", { color: "#475569" }, tekst("donkergrijs")),
    element("DIV", {}, element("BR", {})),
    element("DIV", {}, element("SPAN", { weight: "700", styleColor: "rgb(71, 85, 105)" }, tekst("beide"))),
  );
  const alineas = leesBriefAlineas(editor as unknown as HTMLElement);
  assert.deepEqual(alineas, [
    { segmenten: [{ tekst: "Gewoon " }, { tekst: "vet", vet: true }, { tekst: " en " }, { tekst: "donkergrijs", grijs: true }] },
    { segmenten: [] },
    { segmenten: [{ tekst: "beide", vet: true, grijs: true }] },
  ]);
  assert.equal(briefTekst(alineas), "Gewoon vet en donkergrijs\n\nbeide");
});

test("Punten en nummering zijn aparte lijstitems; een handmatige regelbreuk behoudt de inspringing", () => {
  const editor = element("DIV", {},
    element("UL", {}, element("LI", {}, tekst("Eerste"), element("BR", {}), tekst("vervolg"))),
    element("OL", {}, element("LI", {}, tekst("Eén")), element("LI", {}, tekst("Twee"))),
    element("P", {}, tekst("Tussenregel")),
    element("OL", {}, element("LI", {}, tekst("Opnieuw één"))),
  );
  const alineas = leesBriefAlineas(editor as unknown as HTMLElement);
  assert.deepEqual(alineas.map(({ opsomming }) => opsomming ?? null), ["punt", 1, 2, null, 1]);
  const regels = maakBriefRegels(alineas, 100, (invoer) => invoer.length);
  assert.deepEqual(regels.map(({ voorvoegsel }) => voorvoegsel ?? null), ["•", null, "1.", "2.", null, "1."]);
  assert.equal(regels[1].inspringing, regels[0].inspringing);
  assert.equal(regels[1].segmenten[0].tekst, "vervolg");
});

test("Woorden over twee opmaaksegmenten blijven één woord en te lange woorden worden afgebroken", () => {
  const regels = maakBriefRegels([{ segmenten: [{ tekst: "X " }, { tekst: "Voor", vet: true }, { tekst: "beeld" }] }], 9, (invoer) => invoer.length);
  assert.deepEqual(regels.map(({ segmenten }) => segmenten), [
    [{ tekst: "X" }], [{ tekst: "Voor", vet: true }, { tekst: "beeld" }],
  ]);
  const langeRegels = maakBriefRegels([{ segmenten: [{ tekst: "abcdefgh", grijs: true }] }], 5, (invoer) => invoer.length);
  assert.deepEqual(langeRegels.map(({ segmenten }) => segmenten), [
    [{ tekst: "abcde", grijs: true }], [{ tekst: "fgh", grijs: true }],
  ]);
});
