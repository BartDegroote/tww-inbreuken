import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import RokenLeasingmail from "../app/105-roken/RokenLeasingmail";
import { maakRokenLeasingmail } from "../lib/roken-concept";
import { LEASINGCONTACTEN, maakLeasingEml, maakLeasingMailto, TWW_OOST_VLAANDEREN_CC } from "../lib/roken-leasingmail";

const kbc = "contact@kbcautolease.be";
const mail = maakRokenLeasingmail("02/2026/0042", "1-ABC-123", "Alex Dées");

test("De pop-up toont de keuzelijst en Outlook-actie, maar geen mailvoorbeeld", () => {
  const html = renderToStaticMarkup(createElement(RokenLeasingmail, { mail, onSluit: () => {} }));
  assert.match(html, /<select\b/);
  assert.match(html, /<option value="kbc">KBC Autolease nv<\/option>/);
  assert.match(html, /<option value="fraikin">FRAIKIN BELGIUM TRUCK RENTING nv<\/option>/);
  assert.match(html, /<a role="link" aria-disabled="true"[^>]*>.*Openen in Outlook<\/a>/);
  assert.doesNotMatch(html, /Vraag om identificatie leasingnemer|Geachte heer|1-ABC-123|mailto:/);
});

test("KBC vult het opgegeven adres in en de mailkoppeling geeft het vaste cc-adres door", () => {
  assert.equal(LEASINGCONTACTEN.find(({ id }) => id === "kbc")?.adres, kbc);
  const uri = maakLeasingMailto(kbc, mail);
  assert.ok(uri);
  assert.match(uri, /^mailto:contact@kbcautolease\.be\?/);
  const params = new URL(uri).searchParams;
  assert.equal(params.get("cc"), TWW_OOST_VLAANDEREN_CC);
  assert.equal(params.get("subject"), mail.onderwerp);
  assert.equal(params.get("body"), mail.tekst.replaceAll("\n", "\r\n"));
});

test("Fraikin vult info@fraikin.be in bij openen in Outlook", () => {
  const fraikin = LEASINGCONTACTEN.find(({ id }) => id === "fraikin");
  assert.ok(fraikin);
  assert.match(maakLeasingMailto(fraikin.adres, mail) ?? "", /^mailto:info@fraikin\.be\?/);
});

test("Een aangepast of nog leeg adres werkt voor de mailkoppeling en het Outlook-concept", () => {
  assert.match(maakLeasingMailto("testen+alias@voorbeeld.be", mail) ?? "", /^mailto:testen%2Balias@voorbeeld\.be\?/);
  assert.match(maakLeasingEml("testen+alias@voorbeeld.be", mail) ?? "", /\r\nTo: testen\+alias@voorbeeld\.be\r\n/);
  const zonderAan = maakLeasingEml("", mail);
  assert.ok(zonderAan);
  assert.doesNotMatch(zonderAan, /^To:/m);
  assert.match(zonderAan, /^Cc: tww\.oost-vlaanderen@werk\.belgie\.be\r$/m);
  assert.match(maakLeasingMailto("", mail) ?? "", /^mailto:\?cc=/);
});

test("Het .eml-bestand bevat de ontvanger, cc, ongezonden status en de volledige UTF-8-tekst", () => {
  const eml = maakLeasingEml(kbc, mail);
  assert.ok(eml);
  const [kop, inhoud] = eml.split("\r\n\r\n");
  assert.match(kop, /^X-Unsent: 1\r$/m);
  assert.match(kop, /^To: contact@kbcautolease\.be\r$/m);
  assert.match(kop, /^Cc: tww\.oost-vlaanderen@werk\.belgie\.be\r$/m);
  const onderwerp = Array.from(kop.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g), (match) => Buffer.from(match[1], "base64").toString("utf8")).join("");
  assert.equal(onderwerp, mail.onderwerp);
  assert.ok(kop.split("\r\n").every((regel) => regel.length <= 78));
  assert.ok(inhoud.split("\r\n").every((regel) => regel.length <= 76));
  assert.equal(Buffer.from(inhoud, "base64").toString("utf8"), mail.tekst.replaceAll("\n", "\r\n"));
});

test("Een ongeldig adres of meerdere geadresseerden levert geen mailbestand of koppeling op", () => {
  for (const adres of ["niet-een-adres", "een@voorbeeld.be,twee@voorbeeld.be", "een@voorbeeld.be?bcc=ander@voorbeeld.be", "een@voorbeeld.be\r\nBcc: ander@voorbeeld.be"]) {
    assert.equal(maakLeasingMailto(adres, mail), null);
    assert.equal(maakLeasingEml(adres, mail), null);
  }
});
