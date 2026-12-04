import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export function rrnOpslagBeschikbaar(): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(process.env.AFSTAPPING_RRN_SLEUTEL ?? "");
}

function sleutel(): Buffer {
  if (!rrnOpslagBeschikbaar()) throw new Error("RRN-opslag is niet ingesteld.");
  return Buffer.from(process.env.AFSTAPPING_RRN_SLEUTEL ?? "", "base64url");
}

function context(afstappingId: string): Buffer {
  return Buffer.from(`afstapping:slachtoffer:rrn:v1:${afstappingId}`, "utf8");
}

export function versleutelRrn(cijfers: string, afstappingId: string): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sleutel(), nonce);
  cipher.setAAD(context(afstappingId));
  const versleuteld = Buffer.concat([cipher.update(cijfers, "utf8"), cipher.final()]);

  return ["v1", nonce.toString("base64url"), versleuteld.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

export function ontsleutelRrn(opgeslagen: string, afstappingId: string): string {
  const [versie, nonce, inhoud, tag, extra] = opgeslagen.split(".");
  if (versie !== "v1" || !nonce || !inhoud || !tag || extra !== undefined) throw new Error("Ongeldige RRN-opslag.");

  const decipher = createDecipheriv("aes-256-gcm", sleutel(), Buffer.from(nonce, "base64url"), { authTagLength: 16 });
  decipher.setAAD(context(afstappingId));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(inhoud, "base64url")), decipher.final()]).toString("utf8");
}
