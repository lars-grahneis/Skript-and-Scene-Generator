import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { AddressInfo } from "node:net";
import demo from "../../demo/projekt.json";
import { baueApp } from "../../server/app.ts";
import { ladeKonfiguration } from "../../server/konfiguration.ts";
import { pruefeProjekt } from "../../shared/schema.ts";
import type { Projekt } from "../../shared/typen.ts";
import { TESTSCHLUESSEL, starteHeygen } from "../acceptance/fakes/heygen.mjs";

export const demoProjekt = (): Projekt => pruefeProjekt(structuredClone(demo));
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
export { TESTSCHLUESSEL };

/** Startet den Server im Testprozess, mit nachgebildeten Gegenstellen. */
export async function starteServer(umgebung: Record<string, string> = {}, ordner = mkdtempSync(join(tmpdir(), "avatorium-unit-"))) {
  const zustand = join(ordner, "ki");
  mkdirSync(zustand, { recursive: true });
  const programm = (art: string) => {
    const pfad = join(ordner, art);
    writeFileSync(pfad, `#!/bin/sh\nexec "${process.execPath}" "${resolve("tests/acceptance/fakes/ki-programm.mjs")}" ${art} "${zustand}" "$@"\n`);
    chmodSync(pfad, 0o755);
    return pfad;
  };
  const heygen = await starteHeygen();
  const k = ladeKonfiguration(
    { AVATORIUM_DATA_DIR: join(ordner, "daten"), AVATORIUM_CLAUDE_BIN: programm("claude"), AVATORIUM_CODEX_BIN: programm("codex"), HEYGEN_API_KEY: TESTSCHLUESSEL, HEYGEN_BASE_URL: heygen.basis, ...umgebung },
    {},
  );
  // Der Port steht erst nach dem Lauschen fest, die Host-Prüfung braucht ihn vorher.
  const probe = (await import("node:net")).createServer();
  await new Promise<void>((r) => probe.listen(0, "127.0.0.1", r));
  k.port = (probe.address() as AddressInfo).port;
  await new Promise((r) => probe.close(r));
  const server = await baueApp(k, join(ordner, "kein-web"));
  await new Promise<void>((r) => server.listen(k.port, "127.0.0.1", r));

  const api = async (methode: string, pfad: string, inhalt?: unknown, kopf: Record<string, string> = {}) => {
    const roh = Buffer.isBuffer(inhalt);
    const antwort = await fetch(`http://127.0.0.1:${k.port}/api${pfad}`, {
      method: methode,
      headers: { ...(inhalt === undefined || roh ? {} : { "content-type": "application/json" }), ...kopf },
      body: inhalt === undefined ? null : roh ? new Uint8Array(inhalt) : JSON.stringify(inhalt),
    });
    const text = await antwort.text();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* kein JSON */ }
    return { status: antwort.status, text, json, kopf: antwort.headers };
  };
  const neu = async (aendern: (p: Projekt) => void = () => {}): Promise<Projekt> => {
    const leer = (await api("POST", "/projekte", { thema: { titel: "Test" } })).json as Projekt;
    const p = { ...demoProjekt(), id: leer.id, revision: leer.revision };
    for (const s of p.fassungen.youtube.szenen) { s.art = "avatar"; s.bild = null; }
    p.heygen = { avatarId: "look_eigen", stimmeId: "voice_eigen" };
    aendern(p);
    return (await api("PUT", `/projekte/${p.id}`, p)).json;
  };
  const freigeben = async (p: Projekt): Promise<Projekt> =>
    (await api("PUT", `/projekte/${p.id}`, { ...p, aussagen: p.aussagen.map((a) => ({ ...a, geprueft: true })), pruefung: { keinPatientenbezug: true, wortlautGelesen: true } })).json;
  const rendern = async (p: Projekt, format = "youtube", weg = "studio") => {
    const v = await api("POST", `/projekte/${p.id}/heygen/vorschau`, { format, weg });
    if (v.status !== 200) throw new Error(v.text);
    return api("POST", `/projekte/${p.id}/heygen/render`, { format, weg, bestaetigung: v.json.bestaetigung });
  };

  return {
    api, neu, freigeben, rendern, heygen, ordner, port: k.port, daten: k.datenordner,
    modus: (m: object) => writeFileSync(join(zustand, "modus.json"), JSON.stringify(m)),
    aufrufe: () => (existsSync(join(zustand, "aufrufe.jsonl")) ? readFileSync(join(zustand, "aufrufe.jsonl"), "utf8").trim().split("\n").map((z) => JSON.parse(z)) : []),
    async stopp(behalten = false) {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await heygen.stopp();
      if (!behalten) rmSync(ordner, { recursive: true, force: true });
    },
  };
}
export type Testserver = Awaited<ReturnType<typeof starteServer>>;
