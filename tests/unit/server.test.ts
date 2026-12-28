import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PNG, TESTSCHLUESSEL, starteServer, type Testserver } from "./hilfe.ts";

let t: Testserver;
beforeAll(async () => { t = await starteServer({ AVATORIUM_KI_TIMEOUT_MS: "4000", HEYGEN_USD_PER_MINUTE: "2" }); });
afterAll(() => t.stopp());
beforeEach(() => {
  t.modus({});
  Object.assign(t.heygen.zustand, { videoFehler: null, verbindungAbbrechen: false, statusFolge: ["pending", "processing", "completed"], eingebrannt: false });
});
const code = (a: { status: number; json: { fehler?: { code: string } } }) => [a.status, a.json?.fehler?.code];
const lebt = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

describe("KI-Aufruf", () => {
  const ki = (id: string, teil: object = {}) => t.api("POST", `/projekte/${id}/ki`, { motor: "claude", aufgabe: "skript", ...teil });

  it("R-30 R-32: Argumente, leerer Ordner, bereinigte Umgebung", async () => {
    const geheim = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "OPENAI_API_KEY", "CODEX_API_KEY", "HEYGEN_API_KEY"];
    const vorher = geheim.map((n) => process.env[n]);
    geheim.forEach((n) => (process.env[n] = "x"));
    try {
      const p = await t.neu();
      expect((await ki(p.id, { aufgabe: "quellen" })).status).toBe(200);
      expect((await ki(p.id, { motor: "codex", aufgabe: "quellen" })).status).toBe(200);
      expect((await ki(p.id, { motor: "codex", aufgabe: "szenen" })).status).toBe(200);
      const [claude, codex, ohneSuche] = t.aufrufe().slice(-3);
      expect(claude.args.join(" ")).toMatch(/^-p --output-format json --json-schema .* --tools WebSearch --allowedTools WebSearch/);
      expect(claude.args).not.toContain("--bare");
      expect(codex.args.slice(0, 6)).toEqual(["exec", "--sandbox", "read-only", "--skip-git-repo-check", "--web-search", "live"]);
      expect(codex.args.at(-1)).toBe("-");
      expect(ohneSuche.args).not.toContain("--web-search");
      for (const a of [claude, codex]) {
        expect(a.ordnerInhalt).toEqual([]);
        expect(existsSync(a.ordner)).toBe(false);
        expect(a.umgebung.filter((n: string) => geheim.includes(n))).toEqual([]);
        expect(a.args.join(" ")).not.toContain("Zielgruppe");
        expect(a.eingabe).toContain("Zielgruppe");
      }
    } finally {
      geheim.forEach((n, i) => (vorher[i] === undefined ? delete process.env[n] : (process.env[n] = vorher[i])));
    }
  });

  it("R-33: Fehler lassen das Projekt unverändert", async () => {
    const p = await t.neu();
    t.modus({ istFehler: true });
    const a = await ki(p.id);
    expect(code(a)).toEqual([502, "ki_fehler"]);
    expect(a.json.fehler.nachricht).toContain("Nutzungslimit erreicht");
    t.modus({ absturz: true });
    expect(code(await ki(p.id))).toEqual([502, "ki_fehler"]);
    expect(code(await ki(p.id, { motor: "codex" }))).toEqual([502, "ki_fehler"]);
    t.modus({ antwort: { falsch: 1 } });
    expect(code(await ki(p.id))).toEqual([422, "ki_antwort_ungueltig"]);
    expect(code(await ki(p.id, { motor: "codex" }))).toEqual([422, "ki_antwort_ungueltig"]);
    expect((await t.api("GET", `/projekte/${p.id}`)).json).toEqual(p);
  });

  it("R-33: beendet ein hängendes Programm und lässt keinen zweiten Auftrag zu", async () => {
    const p = await t.neu();
    t.modus({ haengen: true });
    const vorher = t.aufrufe().length;
    const erster = ki(p.id);
    while (t.aufrufe().length === vorher) await new Promise((r) => setTimeout(r, 25));
    expect(code(await ki(p.id))).toEqual([409, "ki_laeuft"]);
    expect(code(await erster)).toEqual([504, "ki_timeout"]);
    expect(lebt(t.aufrufe().at(-1).pid)).toBe(false);
  });

  it("übernimmt Änderungen, die während des Auftrags gespeichert wurden, und prüft den Auftrag vorab", async () => {
    const p = await t.neu();
    const lauf = ki(p.id);
    const zwischen = (await t.api("PUT", `/projekte/${p.id}`, { ...p, thema: { ...p.thema, notizen: "zwischendurch" } })).json;
    expect(zwischen.thema.notizen).toBe("zwischendurch");
    expect((await lauf).json.thema.notizen).toBe("zwischendurch");
    expect(code(await ki(p.id, { aufgabe: "szene", szeneId: "fehlt" }))).toEqual([404, "nicht_gefunden"]);
    expect(code(await ki(p.id, { motor: "bash" }))).toEqual([400, "ungueltig"]);
  });
});

describe("Speichern", () => {
  it("R-15: feste Felder bleiben, unbekannte fallen weg", async () => {
    const p = await t.neu();
    const { json } = await t.api("PUT", `/projekte/${p.id}`, { ...p, id: "anders", erstelltAm: "2000-01-01", renders: [{ id: "x" }], fremd: 1 });
    expect(json).toMatchObject({ id: p.id, erstelltAm: p.erstelltAm, renders: [], revision: p.revision + 1 });
    expect(json).not.toHaveProperty("fremd");
    expect(code(await t.api("PUT", `/projekte/${p.id}`, { ...json, thema: 5 }))).toEqual([400, "ungueltig"]);
    expect(code(await t.api("POST", "/projekte", { thema: { titel: " " } }))).toEqual([400, "ungueltig"]);
  });

  it("R-23: gleichzeitiges Speichern gewinnt genau einmal, keine Reste", async () => {
    const p = await t.neu();
    const alle = await Promise.all([1, 2, 3, 4].map((n) => t.api("PUT", `/projekte/${p.id}`, { ...p, thema: { ...p.thema, notizen: String(n) } })));
    expect(alle.map((a) => a.status).sort()).toEqual([200, 409, 409, 409]);
    expect(readdirSync(join(t.daten, "projekte", p.id)).filter((d) => d.endsWith(".tmp"))).toEqual([]);
  });

  it("R-23: eine beschädigte Datei stört die übrigen nicht", async () => {
    const p = await t.neu();
    mkdirSync(join(t.daten, "projekte", "kaputt"));
    writeFileSync(join(t.daten, "projekte", "kaputt", "projekt.json"), '{"halb":');
    const liste = await t.api("GET", "/projekte");
    expect(liste.json.map((x: { id: string }) => x.id)).toContain(p.id);
    expect(code(await t.api("GET", "/projekte/kaputt"))).toEqual([500, "projekt_beschaedigt"]);
    expect((await t.api("DELETE", "/projekte/kaputt")).status).toBe(204);
  });
});

describe("Bilder", () => {
  it("R-21: prüft Inhalt, Typ und Größe und räumt entfernte Bilder weg", async () => {
    const p = await t.neu();
    const lade = (b: Buffer, typ = "image/png", szene = "y01") => t.api("POST", `/projekte/${p.id}/bilder?szeneId=${szene}`, b, { "content-type": typ });
    expect((await lade(Buffer.from("<svg onload=alert(1)>"))).status).toBe(415);
    expect((await lade(PNG, "image/jpeg")).status).toBe(415);
    expect((await lade(PNG, "image/gif")).status).toBe(415);
    expect((await lade(PNG, "image/png", "fehlt")).status).toBe(404);
    expect((await lade(Buffer.alloc(33 * 1024 * 1024))).status).toBe(413);
    const mit = (await lade(PNG)).json;
    const { bild } = mit.fassungen.youtube.szenen[0];
    expect(bild).toMatchObject({ herkunft: "sonstige", kiErzeugt: false, anonymisiert: false, rechteGeklaert: false });
    const pfad = join(t.daten, "projekte", p.id, "medien", bild.datei);
    expect(readFileSync(pfad)).toEqual(PNG);
    mit.fassungen.youtube.szenen[0].bild = null;
    await t.api("PUT", `/projekte/${p.id}`, mit);
    expect(existsSync(pfad)).toBe(false);
  });

  it("R-43: KI-Histologie bleibt gesperrt", async () => {
    const p = await t.neu((x) => { x.fassungen.youtube.szenen[0]!.bild = { datei: "a.png", herkunft: "histologie", kiErzeugt: true, quelle: "x", anonymisiert: true, rechteGeklaert: true }; });
    p.fassungen.youtube.szenen[0]!.bild!.kiErzeugt = false;
    const neu = await t.freigeben(p);
    expect((await t.api("GET", `/projekte/${neu.id}/pruefung`)).json.offen.map((o: { code: string }) => o.code)).toEqual(["ki_histologie"]);
    for (const pfad of ["heygen/prompt", "paket", "paket.zip"]) expect((await t.api("GET", `/projekte/${neu.id}/${pfad}`)).status).toBe(409);
  });
});

describe("Sicherheit", () => {
  const roh = (pfad: string, methode = "GET", kopf: Record<string, string> = {}) =>
    new Promise<number>((ok, nein) => {
      const r = request({ host: "127.0.0.1", port: t.port, path: pfad, method: methode, headers: kopf }, (a) => { a.resume(); ok(a.statusCode!); });
      r.on("error", nein);
      r.end(methode === "POST" ? "x=1" : undefined);
    });
  it("R-71 R-72: fremder Inhalt, fremde Pfade, fremde Herkunft", async () => {
    const p = await t.neu();
    const { port } = t;
    expect(await roh("/api/projekte", "POST", { "content-type": "text/plain" })).toBe(415);
    expect(await roh("/api/projekte", "POST", { "content-type": "application/x-www-form-urlencoded" })).toBe(415);
    for (const pfad of [`/api/projekte/${p.id}/medien/..%2fprojekt.json`, `/api/projekte/${p.id}/medien/../projekt.json`, "/api/projekte/..%2f..%2fetc", "/../package.json", "/%2e%2e/package.json"]) expect(await roh(pfad)).toBeGreaterThanOrEqual(400);
    for (const origin of ["null", "https://boese.example", `http://127.0.0.1:${port + 1}`]) expect((await t.api("DELETE", `/projekte/${p.id}`, undefined, { origin })).status).toBe(403);
    const a = await t.api("GET", "/health");
    expect(a.kopf.get("access-control-allow-origin")).toBeNull();
    expect(a.kopf.get("content-security-policy")).toMatch(/script-src 'self';/);
    expect((await t.api("DELETE", `/projekte/${p.id}`, undefined, { origin: `http://localhost:${port}` })).status).toBe(204);
  });
});

describe("HeyGen", () => {
  const stand = async (id: string, renderId: string) => (await t.api("POST", `/projekte/${id}/renders/${renderId}/aktualisieren`)).json;

  it("R-54: Bildszenen, Upload, professionelle Stimme und wörtlicher Text", async () => {
    let p = await t.neu((x) => {
      x.fassungen.youtube.szenen = x.fassungen.youtube.szenen.slice(0, 3);
      const [a, b, c] = x.fassungen.youtube.szenen;
      a!.sprechtext = '  Zeile 1\n"Zeile" 2 – ½ 😀  ';
      b!.art = c!.art = "bild";
      c!.sprechtext = " ";
      c!.standdauer = 4;
      x.heygen.stimmeId = "voice_profi";
    });
    for (const s of ["y02", "y03"]) p = (await t.api("POST", `/projekte/${p.id}/bilder?szeneId=${s}`, PNG, { "content-type": "image/png" })).json;
    for (const s of p.fassungen.youtube.szenen) if (s.bild) s.bild.rechteGeklaert = true;
    p = await t.freigeben(p);
    const uploads = () => t.heygen.zustand.anfragen.filter((a) => a.pfad === "/v3/assets").length;
    const vorher = uploads();
    const v = await t.api("POST", `/projekte/${p.id}/heygen/vorschau`, { format: "youtube", weg: "studio" });
    expect(v.json.anfrage.scenes[1].source.asset_id).toBe(`lokal:${p.fassungen.youtube.szenen[1]!.bild!.datei}`);
    expect(uploads()).toBe(vorher);
    const r = await t.api("POST", `/projekte/${p.id}/heygen/render`, { format: "youtube", weg: "studio", bestaetigung: v.json.bestaetigung });
    expect(r.json.status).toBe("laeuft");
    expect(uploads()).toBe(vorher + 2);
    const { inhalt } = t.heygen.renderAnfragen().at(-1)!;
    const engine = { engine_settings: { engine_type: "heygen_voice" } };
    expect(inhalt).toMatchObject({ type: "studio", aspect_ratio: "16:9", resolution: "1080p", caption: { file_format: "srt" } });
    expect(inhalt!["scenes"]).toEqual([
      { type: "avatar_video", input: { type: "avatar", avatar_id: "look_eigen", script: p.fassungen.youtube.szenen[0]!.sprechtext, voice_id: "voice_profi", voice_settings: engine } },
      { type: "image", source: { type: "asset_id", asset_id: expect.stringMatching(/^asset_/) }, script: p.fassungen.youtube.szenen[1]!.sprechtext, voice_id: "voice_profi", voice_settings: engine },
      { type: "image", source: { type: "asset_id", asset_id: expect.stringMatching(/^asset_/) }, duration: 4 },
    ]);
    // Dieselbe Bestätigung gilt kein zweites Mal.
    expect(code(await t.api("POST", `/projekte/${p.id}/heygen/render`, { format: "youtube", weg: "studio", bestaetigung: v.json.bestaetigung }))).toEqual([409, "bestaetigung_ungueltig"]);
  });

  it("R-53: eine geänderte Anfrage macht die Bestätigung ungültig", async () => {
    const p = await t.freigeben(await t.neu());
    const v = await t.api("POST", `/projekte/${p.id}/heygen/vorschau`, { format: "linkedin", weg: "studio" });
    const vorher = t.heygen.renderAnfragen().length;
    await t.api("PUT", `/projekte/${p.id}`, { ...p, heygen: { ...p.heygen, avatarId: "look_zwei" } });
    expect(code(await t.api("POST", `/projekte/${p.id}/heygen/render`, { format: "linkedin", weg: "studio", bestaetigung: v.json.bestaetigung }))).toEqual([409, "bestaetigung_ungueltig"]);
    expect(t.heygen.renderAnfragen().length).toBe(vorher);
  });

  it("R-52 R-54: Grenzen", async () => {
    const vorschau = async (fn: Parameters<Testserver["neu"]>[0]) => {
      const p = await t.freigeben(await t.neu(fn));
      return code(await t.api("POST", `/projekte/${p.id}/heygen/vorschau`, { format: "youtube", weg: "studio" }));
    };
    expect(await vorschau((p) => { p.heygen.stimmeId = ""; })).toEqual([422, "avatar_fehlt"]);
    expect(await vorschau((p) => { p.fassungen.youtube.szenen[0]!.sprechtext = " "; })).toEqual([422, "heygen_limit"]);
    expect(await vorschau((p) => { p.fassungen.youtube.szenen[0]!.sprechtext = "x".repeat(5001); })).toEqual([422, "heygen_limit"]);
    expect(await vorschau((p) => { const s = p.fassungen.youtube.szenen[0]!; p.fassungen.youtube.szenen = Array.from({ length: 51 }, (_, i) => ({ ...s, id: `s${i}` })); })).toEqual([422, "heygen_limit"]);
  });

  it("R-56: unklarer Ausgang, dieselbe Anfrage mit demselben Schlüssel, nur ein Video", async () => {
    const p = await t.freigeben(await t.neu());
    t.heygen.zustand.verbindungAbbrechen = true;
    const vorher = t.heygen.renderAnfragen().length;
    const r = (await t.rendern(p)).json;
    expect(r.status).toBe("unklar");
    expect(t.heygen.renderAnfragen().length).toBe(vorher + 1);
    t.heygen.zustand.verbindungAbbrechen = false;
    const wieder = await Promise.all([1, 2].map(() => t.api("POST", `/projekte/${p.id}/renders/${r.id}/wiederholen`)));
    expect(wieder.map((w) => w.status).sort()).toEqual([200, 409]);
    const [a, b] = t.heygen.renderAnfragen().slice(-2);
    expect(b!.rohtext).toBe(a!.rohtext);
    expect(b!.idem).toBe(a!.idem);
    expect(a!.idem).toBe(r.idempotencyKey);
    expect(code(await t.api("POST", `/projekte/${p.id}/renders/${r.id}/wiederholen`))).toEqual([409, "nicht_erlaubt"]);
  });

  it("R-55 R-57: Agent, eingebrannte Untertitel, Paket mit Video", async () => {
    const p = await t.freigeben(await t.neu());
    t.heygen.zustand.eingebrannt = true;
    const r = (await t.rendern(p, "linkedin", "agent")).json;
    const { pfad, inhalt } = t.heygen.renderAnfragen().at(-1)!;
    expect(pfad).toBe("/v3/video-agents");
    expect(inhalt).toMatchObject({ mode: "generate", avatar_id: "look_eigen", voice_id: "voice_eigen", orientation: "portrait" });
    let s = r;
    for (let i = 0; i < 3; i++) s = await stand(p.id, r.id);
    expect(s).toMatchObject({ status: "fertig", dauerEcht: 61.4 });
    expect((await t.api("GET", `/projekte/${p.id}/medien/${s.dateien.video}`)).text).toBe("VIDEO:eingebrannt.mp4");
    const teil = await t.api("GET", `/projekte/${p.id}/medien/${s.dateien.video}`, undefined, { range: "bytes=0-4" });
    expect([teil.status, teil.text]).toEqual([206, "VIDEO"]);
    const zip = (await t.api("GET", `/projekte/${p.id}/paket.zip?format=linkedin`)).text;
    for (const n of ["video.mp4", "untertitel.srt", "VIDEO:eingebrannt.mp4"]) expect(zip).toContain(n);
    expect((await t.api("GET", `/projekte/${p.id}/paket.zip?format=youtube`)).text).not.toContain("video.mp4");
    expect((await t.api("DELETE", `/projekte/${p.id}`)).status).toBe(204);
    expect(existsSync(join(t.daten, "projekte", p.id))).toBe(false);
  });

  it("R-57 R-58: Ablehnung und gescheiterter Render sind verständlich und ohne Schlüssel", async () => {
    const p = await t.freigeben(await t.neu());
    for (const [status, muster] of [[401, /ungültig/], [402, /Guthaben/], [429, /zu viele Anfragen/], [400, /Grund •••/]] as const) {
      t.heygen.zustand.videoFehler = { status, code: "x", message: `Grund ${TESTSCHLUESSEL}` };
      const r = (await t.rendern(p)).json;
      expect(r.status).toBe("fehlgeschlagen");
      expect(r.fehler).toMatch(muster);
      expect(r.fehler).not.toContain(TESTSCHLUESSEL);
    }
    t.heygen.zustand.videoFehler = null;
    t.heygen.zustand.statusFolge = ["failed"];
    const r = (await t.rendern(p)).json;
    expect(await stand(p.id, r.id)).toMatchObject({ status: "fehlgeschlagen", fehler: expect.stringContaining("Asset konnte nicht geladen werden") });
    const abfragen = t.heygen.zustand.anfragen.length;
    await stand(p.id, r.id);
    expect(t.heygen.zustand.anfragen.length).toBe(abfragen);
  });

  it("R-51: liest alle Seiten, nur fertige Avatare", async () => {
    expect((await t.api("GET", "/heygen/avatare")).json.map((a: { id: string }) => a.id)).toEqual(["look_eigen", "look_zwei"]);
    expect((await t.api("GET", "/heygen/stimmen?sprache=en")).json.map((s: { id: string }) => s.id)).toEqual(["voice_eigen", "voice_profi", "voice_en"]);
  });
});

describe("Neustart und fehlender Schlüssel", () => {
  it("R-56: ein Render mitten im Senden wird unklar; ohne Schlüssel 503", async () => {
    const eins = await starteServer();
    const p = await eins.freigeben(await eins.neu());
    eins.heygen.zustand.verbindungAbbrechen = true;
    const r = (await eins.rendern(p)).json;
    const datei = join(eins.daten, "projekte", p.id, "projekt.json");
    writeFileSync(datei, readFileSync(datei, "utf8").replace('"status": "unklar"', '"status": "gesendet"'));
    await eins.stopp(true);
    const zwei = await starteServer({ HEYGEN_API_KEY: "" }, eins.ordner);
    try {
      expect((await zwei.api("GET", `/projekte/${p.id}`)).json.renders[0]).toMatchObject({ id: r.id, status: "unklar" });
      for (const a of [await zwei.api("GET", "/heygen/avatare"), await zwei.api("POST", `/projekte/${p.id}/heygen/vorschau`, { format: "youtube", weg: "studio" }), await zwei.api("POST", `/projekte/${p.id}/renders/${r.id}/wiederholen`)])
        expect(code(a)).toEqual([503, "heygen_schluessel_fehlt"]);
    } finally {
      await zwei.stopp();
    }
  });
});
