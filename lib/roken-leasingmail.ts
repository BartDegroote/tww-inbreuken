export const TWW_OOST_VLAANDEREN_CC = "tww.oost-vlaanderen@werk.belgie.be";
export const TWW_CONTACTBRON = "https://werk.belgie.be/nl/contact/arbeidsinspectie";

export const LEASINGCONTACTEN = [
  { id: "arval", naam: "Arval Belgium", adres: "fines.be@arval.be", bron: "https://www.arval.be/klantentoegang/bekeuringen-veelgestelde-vragen-0" },
  { id: "athlon", naam: "Athlon Belgium", adres: "driverdesk.belgium@athlon.com", bron: "https://www.athlon.com/be/contacteer-ons/algemeen-aanvraagformulier/" },
  { id: "ayvens", naam: "Ayvens Belgium", adres: "be@ayvens.com", bron: "https://www.ayvens.com/en-be/services-and-faq/" },
  { id: "fraikin", naam: "FRAIKIN BELGIUM TRUCK RENTING nv", adres: "info@fraikin.be", bron: "https://rent.fraikin.be/locaties/fraikin-wommelgem-be" },
  { id: "jent", naam: "J&T Autolease België", adres: "info@jentautolease.be", bron: "https://www.vanmossel.be/vestigingen/jt-autolease-belgie" },
  { id: "kbc", naam: "KBC Autolease nv", adres: "contact@kbcautolease.be", bron: "https://www.kbc.be/autolease/en/fleet-manager/digital-invoicing.html" },
  { id: "van-mossel", naam: "Van Mossel Autolease België", adres: "autolease@vanmossel.be", bron: "https://www.vanmossel.be/vestigingen/van-mossel-autolease-belgie" },
] as const;

type Leasingmail = { onderwerp: string; tekst: string };

function controleerOntvanger(invoer: string): string | null {
  if (/\p{Cc}/u.test(invoer)) return null;
  const adres = invoer.trim();
  if (!adres) return "";
  // Eén gewoon e-mailadres, zonder weergavenaam of extra geadresseerden.
  const match = /^([a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*)@([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)$/i.exec(adres);
  return match && adres.length <= 254 && match[1].length <= 64 && match[2].split(".").every((deel) => deel.length <= 63) ? adres : null;
}

function veiligOnderwerp(onderwerp: string): string {
  return onderwerp.replace(/\p{Cc}+/gu, " ");
}

function crlf(tekst: string): string {
  return tekst.replace(/\r\n|\n|\r/g, "\r\n");
}

export function maakLeasingMailto(ontvanger: string, mail: Leasingmail): string | null {
  const adres = controleerOntvanger(ontvanger);
  if (adres === null) return null;
  const gecodeerdAdres = adres.split("@").map(encodeURIComponent).join("@");
  return `mailto:${gecodeerdAdres}?cc=${encodeURIComponent(TWW_OOST_VLAANDEREN_CC)}&subject=${encodeURIComponent(veiligOnderwerp(mail.onderwerp))}&body=${encodeURIComponent(crlf(mail.tekst))}`;
}

const utf8 = new TextEncoder();

function naarBase64(tekst: string): string {
  return btoa(Array.from(utf8.encode(tekst), (byte) => String.fromCharCode(byte)).join(""));
}

function mimeOnderwerp(onderwerp: string): string {
  const delen: string[] = [];
  let deel = "";
  let lengte = 0;
  for (const teken of veiligOnderwerp(onderwerp)) {
    const bytes = utf8.encode(teken).length;
    if (lengte + bytes > 42) {
      delen.push(deel);
      deel = "";
      lengte = 0;
    }
    deel += teken;
    lengte += bytes;
  }
  if (deel) delen.push(deel);
  // RFC 2047: splits op tekengrenzen en vouw lange onderwerpregels.
  return delen.map((tekst) => `=?UTF-8?B?${naarBase64(tekst)}?=`).join("\r\n ");
}

export function maakLeasingEml(ontvanger: string, mail: Leasingmail): string | null {
  const adres = controleerOntvanger(ontvanger);
  if (adres === null) return null;
  const inhoud = naarBase64(crlf(mail.tekst)).match(/.{1,76}/g)?.join("\r\n") ?? "";
  return [
    "X-Unsent: 1",
    "MIME-Version: 1.0",
    ...(adres ? [`To: ${adres}`] : []),
    `Cc: ${TWW_OOST_VLAANDEREN_CC}`,
    `Subject: ${mimeOnderwerp(mail.onderwerp)}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    inhoud,
    "",
  ].join("\r\n");
}
