import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { createServer as netServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { TESTSCHLUESSEL, starteHeygen } from "./fakes/heygen.mjs";

const hier = dirname(fileURLToPath(import.meta.url));
export const APP = resolve(process.env.AVATORIUM_APP_DIR ?? join(hier, "../.."));
export const DEMO = JSON.parse(readFileSync(join(hier, "../../demo/projekt.json"), "utf8"));
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
export { TESTSCHLUESSEL };

const freierPort = () => new Promise((r) => {
  const s = netServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => r(port)); });
});

/** Startet die gebaute App mit nachgebildeten Gegenstellen in einem eigenen Datenordner. */
export async function starteApp({ umgebung = {}, daten, ohne = [] } = {}) {
  const ordner = mkdtempSync(join(tmpdir(), "avatorium-test-"));
  const zustand = join(ordner, "ki");
  mkdirSync(zustand);
  const programme = {};
  for (const art of ["claude", "codex"]) {
    const pfad = join(ordner, art);
    writeFileSync(pfad, `#!/bin/sh\nexec "${process.execPath}" "${join(hier, "fakes/ki-programm.mjs")}" ${art} "${zustand}" "$@"\n`);
    chmodSync(pfad, 0o755);
    programme[art] = ohne.includes(art) ? join(ordner, "gibt-es-nicht") : pfad;
  }
  const heygen = await starteHeygen();
  const port = await freierPort();
  const datenordner = daten ?? join(ordner, "daten");
  const env = {
    ...process.env,
    AVATORIUM_PORT: String(port),
    AVATORIUM_DATA_DIR: datenordner,
    AVATORIUM_CLAUDE_BIN: programme.claude,
    AVATORIUM_CODEX_BIN: programme.codex,
    HEYGEN_API_KEY: TESTSCHLUESSEL,
    HEYGEN_BASE_URL: heygen.basis,
    HEYGEN_USD_PER_MINUTE: "",
    ...umgebung,
  };
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete env[k];
  let protokoll = "";
  const prozess = spawn("npm", ["start"], { cwd: APP, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  prozess.stdout.on("data", (d) => (protokoll += d));
  prozess.stderr.on("data", (d) => (protokoll += d));
  const basis = `http://127.0.0.1:${port}`;
  const beenden = () => { try { process.kill(-prozess.pid, "SIGKILL"); } catch {} };

  const api = async (methode, pfad, inhalt, kopf = {}) => {
    const roh = Buffer.isBuffer(inhalt) || typeof inhalt === "string";
    const antwort = await fetch(basis + pfad, {
      method: methode,
      headers: { ...(inhalt === undefined || roh ? {} : { "content-type": "application/json" }), ...kopf },
      body: inhalt === undefined ? undefined : roh ? inhalt : JSON.stringify(inhalt),
    });
    const bytes = Buffer.from(await antwort.arrayBuffer());
    const text = bytes.toString("utf8");
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: antwort.status, json, text, bytes, kopf: antwort.headers };
  };

  const bis = Date.now() + 20_000;
  for (;;) {
    try { if ((await api("GET", "/api/health")).json?.ok) break; } catch {}
    if (Date.now() > bis || prozess.exitCode !== null) {
      beenden(); await heygen.stopp();
      throw new Error(`App startet nicht. Zuerst "npm run build" ausführen.\n${protokoll}`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  return {
    basis, port, api, heygen, datenordner, ordner,
    protokoll: () => protokoll,
    kiModus: (modus) => writeFileSync(join(zustand, "modus.json"), JSON.stringify(modus)),
    kiAufrufe: () => existsSync(join(zustand, "aufrufe.jsonl")) ? readFileSync(join(zustand, "aufrufe.jsonl"), "utf8").trim().split("\n").map((z) => JSON.parse(z)) : [],
    async stopp({ behalten = false } = {}) {
      beenden();
      await heygen.stopp();
      if (!behalten) rmSync(ordner, { recursive: true, force: true });
    },
  };
}

/** Legt ein Projekt mit dem Demo-Inhalt an. `aendern` passt es vor dem Speichern an. */
export async function demoProjekt(app, aendern = (p) => p) {
  const neu = (await app.api("POST", "/api/projekte", { thema: { titel: DEMO.thema.titel } })).json;
  const inhalt = structuredClone(DEMO);
  for (const s of inhalt.fassungen.youtube.szenen) { s.art = "avatar"; s.bild = null; }
  inhalt.heygen = { avatarId: "look_eigen", stimmeId: "voice_eigen" };
  const projekt = { ...inhalt, id: neu.id, revision: neu.revision, erstelltAm: neu.erstelltAm, aktualisiertAm: neu.aktualisiertAm };
  return speichern(app, aendern(projekt) ?? projekt);
}

export async function speichern(app, projekt) {
  const a = await app.api("PUT", `/api/projekte/${projekt.id}`, projekt);
  if (a.status !== 200) throw new Error(`Speichern: ${a.status} ${a.text.slice(0, 400)}`);
  return a.json;
}

/** Bestätigt alles in einem zweiten Speichervorgang, wie es die Lehrperson tun würde. */
export async function freigeben(app, projekt) {
  const p = structuredClone(projekt);
  for (const a of p.aussagen) a.geprueft = true;
  p.pruefung = { keinPatientenbezug: true, wortlautGelesen: true };
  return speichern(app, p);
}

export async function vorschau(app, projekt, format = "youtube", weg = "studio") {
  return app.api("POST", `/api/projekte/${projekt.id}/heygen/vorschau`, { format, weg });
}

export async function rendern(app, projekt, format = "youtube", weg = "studio") {
  const v = await vorschau(app, projekt, format, weg);
  if (v.status !== 200) throw new Error(`Vorschau: ${v.status} ${v.text.slice(0, 300)}`);
  return app.api("POST", `/api/projekte/${projekt.id}/heygen/render`, { format, weg, bestaetigung: v.json.bestaetigung });
}

/** Chromium über Playwright, falls vorhanden. */
export async function browser() {
  const holen = createRequire(import.meta.url);
  let pw;
  for (const name of ["playwright", "@playwright/test", "playwright-core"]) {
    try { pw = holen(name); break; } catch {}
  }
  if (!pw) return null;
  try { return await pw.chromium.launch(); } catch { return null; }
}

/** Liefert einen Ordner unter einem Unterpfad aus, wie GitHub Pages. */
export async function starteStatisch(ordner, unterpfad = "/irgendein-name/") {
  const typen = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
  const anfragen = [];
  const server = createServer((req, res) => {
    const pfad = decodeURIComponent(new URL(req.url, "http://x").pathname);
    anfragen.push(pfad);
    let datei = pfad.startsWith(unterpfad) ? join(ordner, normalize(pfad.slice(unterpfad.length)) || ".") : null;
    if (datei && pfad.endsWith("/")) datei = join(datei, "index.html");
    if (!datei || !existsSync(datei)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": typen[extname(datei)] ?? "application/octet-stream" });
    res.end(readFileSync(datei));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${server.address().port}${unterpfad}`, anfragen, stopp: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
