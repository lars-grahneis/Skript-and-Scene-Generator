import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { H, bild, szene, wort } from "./basis.mjs";
const { PNG, TESTSCHLUESSEL, demoProjekt, freigeben, rendern, speichern, starteApp, vorschau } = H;
let app; before(async () => { app = await starteApp(); }); after(() => app?.stopp());
const frei = async (f) => freigeben(app, await demoProjekt(app, f));
const nur = (s, f = "youtube") => (p) => { p.fassungen[f].szenen = s; };
const zahl = () => app.heygen.renderAnfragen().length;
const post = (p, u, b) => app.api("POST", `/api/projekte/${p.id}/${u}`, b);

test("R-06 Dauer: Rundung, Mindestdauer, Bildszene, Englisch", async () => {
  // de: 13 W = 6 s; 1 W = 2 s (Minimum); 12 W = 5,54 -> 6 s; en: 15 W = 6 s
  const p = await frei(nur([szene({ sprechtext: wort(13) }), szene({ sprechtext: "Ja." }), szene({ sprechtext: ` ${wort(12)}\n ` })]));
  assert.equal((await vorschau(app, p)).json.sekunden, 14);
  const e = await frei((x) => { x.thema.sprache = "en"; x.fassungen.youtube.szenen = [szene({ sprechtext: wort(15) }), szene({ sprechtext: wort(150) })]; });
  assert.equal((await vorschau(app, e)).json.sekunden, 66);
});
test("R-40 Alle HeyGen- und Paketwege sind gesperrt", async () => {
  const p = await demoProjekt(app); const n = zahl();
  const a = [await app.api("GET", `/api/projekte/${p.id}/heygen/prompt?format=linkedin`), await vorschau(app, p), await post(p, "heygen/render", { format: "youtube", weg: "studio", bestaetigung: "x" }), await app.api("GET", `/api/projekte/${p.id}/paket?format=youtube`), await app.api("GET", `/api/projekte/${p.id}/paket.zip?format=youtube`)];
  for (const x of a) { assert.equal(x.status, 409); assert.equal(x.json.fehler.code, "pruefung_offen"); } assert.equal(zahl(), n);
});
test("R-50 Zu langer Text wird abgelehnt statt gekürzt", async () => {
  const p = await frei(nur(Array.from({ length: 4 }, () => szene({ sprechtext: "a".repeat(2999) }))));
  const a = await app.api("GET", `/api/projekte/${p.id}/heygen/prompt?format=youtube`); assert.equal(a.status, 422); assert.equal(a.json.fehler.code, "heygen_limit");
});
test("R-51 Alle Seiten, nur fertige Looks", async () => {
  const a = (await app.api("GET", "/api/heygen/avatare")).json.map((x) => x.id); assert.deepEqual(a.sort(), ["look_eigen", "look_zwei"]);
  assert.ok((await app.api("GET", "/api/heygen/stimmen?sprache=en")).json.some((s) => s.id === "voice_en"));
});
test("R-51 R-52 Fehlender Schlüssel oder Avatar", async () => {
  const p = await frei((x) => { x.heygen.avatarId = ""; }); const a = await vorschau(app, p); assert.equal(a.status, 422); assert.equal(a.json.fehler.code, "avatar_fehlt");
  const o = await starteApp({ umgebung: { HEYGEN_API_KEY: "" } });
  try { const b = await o.api("GET", "/api/heygen/avatare"); assert.equal(b.status, 503); assert.equal(b.json.fehler.code, "heygen_schluessel_fehlt"); } finally { await o.stopp(); }
});
test("R-52 Unbekannter Preis bleibt unbekannt", async () => { assert.equal((await vorschau(app, await frei())).json.kostenUsd, null); });
test("R-53 Bestätigung gilt nur einmal", async () => {
  const p = await frei(); const v = (await vorschau(app, p)).json; const n = zahl(); const k = { format: "youtube", weg: "studio", bestaetigung: v.bestaetigung };
  assert.equal((await post(p, "heygen/render", k)).status, 202); assert.equal((await post(p, "heygen/render", k)).status, 409); assert.equal(zahl(), n + 1);
});
test("R-53 Bestätigung verfällt nach Änderung und gilt nur für ihr Format", async () => {
  let p = await frei(); const v = (await vorschau(app, p)).json; const n = zahl();
  assert.equal((await post(p, "heygen/render", { format: "linkedin", weg: "studio", bestaetigung: v.bestaetigung })).status, 409);
  const w = (await vorschau(app, p)).json; p.heygen.stimmeId = "voice_profi"; p = await speichern(app, p);
  const a = await post(p, "heygen/render", { format: "youtube", weg: "studio", bestaetigung: w.bestaetigung }); assert.equal(a.json.fehler.code, "bestaetigung_ungueltig"); assert.equal(zahl(), n);
});
test("R-54 Ausgabeeinstellungen je Format", async () => {
  const p = await frei(); const y = (await vorschau(app, p)).json.anfrage; const l = (await vorschau(app, p, "linkedin")).json.anfrage;
  assert.equal(y.aspect_ratio, "16:9"); assert.equal(y.resolution, "1080p"); assert.equal(y.caption.file_format, "srt"); assert.ok(!y.caption.style); assert.equal(l.caption.style, "default");
});
test("R-54 Professioneller Stimmklon ohne Modell, sonst mit Engine", async () => {
  const p = await frei((x) => { x.heygen.stimmeId = "voice_profi"; }); const e = (await vorschau(app, p)).json.anfrage.scenes[0].input.voice_settings.engine_settings; assert.equal(e.engine_type, "heygen_voice"); assert.ok(!("model" in e) || e.model == null);
  const q = (await vorschau(app, await frei())).json.anfrage.scenes[0].input.voice_settings.engine_settings; assert.deepEqual([q.engine_type, q.model], ["heygen_voice", "heygen-voice-1"]);
});
test("R-54 Bildszenen: hochladen, Text oder Dauer, nie beides", async () => {
  let p = await demoProjekt(app, nur([szene({ id: "b1", art: "bild", sprechtext: "Text zum Bild." }), szene({ id: "b2", art: "bild", sprechtext: "", standdauer: 7 })]));
  for (const i of ["b1", "b2"]) p = (await app.api("POST", `/api/projekte/${p.id}/bilder?szeneId=${i}&format=youtube`, PNG, { "content-type": "image/png" })).json;
  for (const s of p.fassungen.youtube.szenen) s.bild.rechteGeklaert = true; p = await freigeben(app, await speichern(app, p));
  const v = (await vorschau(app, p)).json; assert.equal(v.sekunden, 9); assert.ok(v.anfrage.scenes[0].source.asset_id.startsWith("lokal:"));
  assert.equal((await rendern(app, p)).status, 202); const s = app.heygen.renderAnfragen().at(-1).inhalt.scenes;
  assert.match(s[0].source.asset_id, /^asset_/); assert.equal(s[0].script, "Text zum Bild."); assert.ok(!("duration" in s[0])); assert.equal(s[1].duration, 7); assert.ok(!("script" in s[1]) && !("voice_id" in s[1]));
});
test("R-54 Grenzen: 50 Szenen, 5.000 Zeichen, leerer Avatartext", async () => {
  for (const s of [Array.from({ length: 51 }, () => szene()), [szene({ sprechtext: "a".repeat(5001) })], [szene(), szene({ sprechtext: "  " })]]) { const a = await vorschau(app, await frei(nur(s))); assert.equal(a.status, 422); assert.equal(a.json.fehler.code, "heygen_limit"); }
});
test("R-54 Sprechtext zeichengenau", async () => {
  const t = 'Größe „5 µm“ – 95 % <b>nicht</b> fett & "so".'; const p = await frei(nur([szene({ sprechtext: t })])); await rendern(app, p); assert.equal(app.heygen.renderAnfragen().at(-1).inhalt.scenes[0].input.script, t);
});
test("R-55 Video Agent bis zur fertigen Datei", async () => {
  const p = await frei(); const r = (await rendern(app, p, "linkedin", "agent")).json; const a = app.heygen.renderAnfragen().at(-1);
  assert.equal(a.pfad, "/v3/video-agents"); assert.equal(a.inhalt.orientation, "portrait"); assert.equal(a.inhalt.avatar_id, "look_eigen"); assert.ok(a.inhalt.prompt.includes(p.fassungen.linkedin.szenen[0].sprechtext));
  let s; for (let i = 0; i < 6; i++) s = (await post(p, `renders/${r.id}/aktualisieren`)).json; assert.equal(s.status, "fertig"); assert.ok(s.videoId);
});
test("R-56 Verbindungsabbruch: unklar, gleicher Schlüssel, keine Automatik", async () => {
  let p = await frei(); const n = zahl(); app.heygen.zustand.verbindungAbbrechen = true; let r;
  try { await rendern(app, p); r = (await app.api("GET", `/api/projekte/${p.id}`)).json.renders.at(-1); } finally { app.heygen.zustand.verbindungAbbrechen = false; }
  assert.equal(r.status, "unklar"); assert.equal(zahl(), n + 1); const erste = app.heygen.renderAnfragen().at(-1); assert.equal(erste.idem, r.idempotencyKey);
  p = (await app.api("GET", `/api/projekte/${p.id}`)).json; p.thema.titel = "Später geändert"; await speichern(app, p);
  const w = await post(p, `renders/${r.id}/wiederholen`); assert.ok(w.status < 300, w.text); const zweite = app.heygen.renderAnfragen().at(-1);
  assert.equal(zahl(), n + 2); assert.equal(zweite.idem, erste.idem); assert.deepEqual(zweite.inhalt, erste.inhalt);
  const x = await post(p, `renders/${r.id}/wiederholen`); assert.equal(x.status, 409); assert.equal(x.json.fehler.code, "nicht_erlaubt"); assert.equal(zahl(), n + 2);
});
test("R-57 Fehlgeschlagener Render nennt den Grund", async () => {
  const alt = app.heygen.zustand.statusFolge; app.heygen.zustand.statusFolge = ["failed"];
  try { const p = await frei(); const r = (await rendern(app, p)).json; const s = (await post(p, `renders/${r.id}/aktualisieren`)).json; assert.equal(s.status, "fehlgeschlagen"); assert.match(s.fehler, /Asset|download/i); } finally { app.heygen.zustand.statusFolge = alt; }
});
test("R-57 LinkedIn nimmt die Fassung mit Untertiteln, YouTube die ohne", async () => {
  Object.assign(app.heygen.zustand, { eingebrannt: true, statusFolge: ["completed"] });
  try { const p = await frei(); for (const [f, n] of [["linkedin", "eingebrannt"], ["youtube", "rein"]]) { const r = (await rendern(app, p, f)).json; const s = (await post(p, `renders/${r.id}/aktualisieren`)).json; assert.equal((await app.api("GET", `/api/projekte/${p.id}/medien/${s.dateien.video}`)).text, `VIDEO:${n}.mp4`); assert.ok(s.dateien.untertitel); } }
  finally { Object.assign(app.heygen.zustand, { eingebrannt: false, statusFolge: ["pending", "processing", "completed"] }); }
});
test("R-58 R-74 Falscher Schlüssel: klare Meldung, Schlüssel nirgends sichtbar", async () => {
  const falsch = "hg-geheim-falsch-9988"; const x = await starteApp({ umgebung: { HEYGEN_API_KEY: falsch } });
  try { const a = await x.api("GET", "/api/heygen/avatare"); assert.ok(a.status >= 400); assert.match(a.json.fehler.nachricht, /Schlüssel/); for (const t of [a.text, (await x.api("GET", "/api/status")).text, x.protokoll()]) assert.ok(!t.includes(falsch)); } finally { await x.stopp(); }
});
test("R-60 Kapitel steigen an und passen zur Dauer", async () => {
  const p = await frei(); const k = (await app.api("GET", `/api/projekte/${p.id}/paket?format=youtube`)).json; const s = k.kapitel.map((x) => { const [m, z] = x.zeit.split(":").map(Number); return m * 60 + z; });
  assert.equal(s[0], 0); s.reduce((a, b) => { assert.ok(b > a); return b; }); assert.ok(s.at(-1) < 268); for (const x of k.kapitel) assert.ok(k.beschreibung.includes(x.zeit)); assert.ok(k.beschreibung.includes(p.thema.lernziel)); assert.equal(k.einblendungen.length, p.fassungen.youtube.szenen.length); assert.equal(k.einblendungen[1].zeit, "00:18");
});
test("R-60 KI-Hinweis in der Videosprache", async () => {
  const p = await frei((x) => { x.thema.sprache = "en"; }); const k = (await app.api("GET", `/api/projekte/${p.id}/paket?format=linkedin`)).json.kiHinweis; assert.match(k, /AI/); assert.match(k, /voice/i); assert.ok(!/Stimme/.test(k));
});
test("R-61 ZIP enthält das fertige Video", async () => {
  app.heygen.zustand.statusFolge = ["completed"];
  try { const p = await frei(); const r = (await rendern(app, p)).json; await post(p, `renders/${r.id}/aktualisieren`); const z = join(app.ordner, "p.zip"); writeFileSync(z, (await app.api("GET", `/api/projekte/${p.id}/paket.zip?format=youtube`)).bytes);
    const o = JSON.parse(execFileSync("python3", ["-I", "-c", "import json,sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps([z.read('video.mp4').decode(),z.read('untertitel.srt').decode(),z.read('quellen.md').decode()]))", z], { encoding: "utf8" })); assert.equal(o[0], "VIDEO:rein.mp4"); assert.match(o[1], /-->/); assert.ok(o[2].includes(p.quellen[0].url)); }
  finally { app.heygen.zustand.statusFolge = ["pending", "processing", "completed"]; }
});
