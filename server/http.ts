import type { IncomingMessage, ServerResponse } from "node:http";
import { AppFehler, ungueltig } from "../shared/fehler.ts";

export const JSON_GRENZE = 10 * 1024 * 1024;
export const BILD_GRENZE = 32 * 1024 * 1024;
/** So viel wird höchstens noch gelesen und verworfen, damit der Aufrufer die Absage empfangen kann. */
const VERWERFEN_BIS = 128 * 1024 * 1024;

export const inhaltstyp = (req: IncomingMessage) => (req.headers["content-type"] ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
export const hatInhalt = (req: IncomingMessage) => req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) > 0;

export async function leseKoerper(req: IncomingMessage, grenze: number): Promise<Buffer> {
  const teile: Buffer[] = [];
  let groesse = 0;
  for await (const teil of req as AsyncIterable<Buffer>) {
    groesse += teil.length;
    if (groesse <= grenze) teile.push(teil);
    else teile.length = 0;
    if (groesse > Math.max(grenze, VERWERFEN_BIS)) break;
  }
  if (groesse > grenze) throw new AppFehler(413, "zu_gross", `Die Datei ist zu groß. Erlaubt sind höchstens ${grenze / 1024 / 1024} MB.`);
  return Buffer.concat(teile);
}

export async function leseJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const roh = await leseKoerper(req, JSON_GRENZE);
  let wert: unknown;
  try {
    wert = JSON.parse(roh.toString("utf8"));
  } catch {
    throw ungueltig("Der Inhalt ist kein gültiges JSON.");
  }
  if (typeof wert !== "object" || wert === null || Array.isArray(wert)) throw ungueltig("Es wird ein JSON-Objekt erwartet.");
  return wert as Record<string, unknown>;
}

/** Prüft den Inhalt selbst, nicht nur die Kopfzeile. */
export function bildart(b: Buffer): "png" | "jpg" | null {
  const png = b.length >= 33 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) && b.toString("latin1", 12, 16) === "IHDR";
  if (png) return "png";
  return b.length >= 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "jpg" : null;
}

export function sendeJson(res: ServerResponse, status: number, wert: unknown): void {
  const inhalt = Buffer.from(JSON.stringify(wert));
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": inhalt.length, "Cache-Control": "no-store" });
  res.end(inhalt);
}

export const SICHERHEITSKOPF: Record<string, string> = {
  // Vorschaubilder der Avatare liegen bei HeyGen, deshalb https bei Bildern.
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https:; media-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
};
