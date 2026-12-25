import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { demoProjekt, freigeben, rendern, starteApp, vorschau } from "./helfer.mjs";

let app;
before(async () => { app = await starteApp({ umgebung: { HEYGEN_USD_PER_MINUTE: "2" } }); });
after(() => app?.stopp());

test("R-50 Prompt zum Kopieren enthält den Sprechtext wörtlich", async () => {
  const p = await freigeben(app, await demoProjekt(app));
  const a = await app.api("GET", `/api/projekte/${p.id}/heygen/prompt?format=linkedin`);
  assert.equal(a.status, 200, a.text);
  assert.ok(a.json.prompt.length <= 10_000);
  for (const s of p.fassungen.linkedin.szenen) assert.ok(a.json.prompt.includes(s.sprechtext));
});

test("R-51 Avatare und Stimmen", async () => {
  const avatare = (await app.api("GET", "/api/heygen/avatare")).json;
  assert.ok(avatare.some((a) => a.id === "look_eigen" && a.name === "Mein Avatar" && a.standardstimme === "voice_eigen"));
  const stimmen = (await app.api("GET", "/api/heygen/stimmen?sprache=de")).json;
  assert.equal(stimmen[0].eigene, true);
  assert.ok(stimmen.some((s) => s.id === "voice_de" && s.eigene === false));
});

test("R-52 R-53 R-54 R-57 Studio-Video von der Vorschau bis zur Datei", async () => {
  const p = await freigeben(app, await demoProjekt(app));
  const vorher = app.heygen.renderAnfragen().length;
  const v = await vorschau(app, p, "linkedin");
  assert.equal(v.status, 200, v.text);
  assert.equal(v.json.sekunden, 69);
  assert.ok(Math.abs(v.json.kostenUsd - (69 / 60) * 2) < 0.011);
  assert.equal(app.heygen.renderAnfragen().length, vorher);

  const r = await app.api("POST", `/api/projekte/${p.id}/heygen/render`, { format: "linkedin", weg: "studio", bestaetigung: v.json.bestaetigung });
  assert.equal(r.status, 202, r.text);
  const anfrage = app.heygen.renderAnfragen().at(-1);
  assert.equal(anfrage.inhalt.type, "studio");
  assert.equal(anfrage.inhalt.aspect_ratio, "9:16");
  assert.deepEqual(anfrage.inhalt.scenes.map((s) => s.input.script), p.fassungen.linkedin.szenen.map((s) => s.sprechtext));
  assert.equal(anfrage.inhalt.scenes[0].input.avatar_id, "look_eigen");
  assert.ok(anfrage.idem);

  let stand;
  for (let i = 0; i < 3; i++) stand = (await app.api("POST", `/api/projekte/${p.id}/renders/${r.json.id}/aktualisieren`)).json;
  assert.equal(stand.status, "fertig");
  assert.equal(stand.dauerEcht, 61.4);
  const video = await app.api("GET", `/api/projekte/${p.id}/medien/${stand.dateien.video}`);
  assert.ok(video.text.startsWith("VIDEO:"));
});

test("R-53 Ohne gültige Bestätigung geht nichts an HeyGen", async () => {
  const p = await freigeben(app, await demoProjekt(app));
  const vorher = app.heygen.renderAnfragen().length;
  const a = await app.api("POST", `/api/projekte/${p.id}/heygen/render`, { format: "youtube", weg: "studio", bestaetigung: "erfunden" });
  assert.equal(a.status, 409);
  assert.equal(a.json.fehler.code, "bestaetigung_ungueltig");
  assert.equal(app.heygen.renderAnfragen().length, vorher);
});

test("R-58 Abgelehnter Render wird verständlich gemeldet", async () => {
  const p = await freigeben(app, await demoProjekt(app));
  app.heygen.zustand.videoFehler = { status: 402, code: "insufficient_credit", message: "Not enough credits" };
  try {
    await rendern(app, p);
    const stand = (await app.api("GET", `/api/projekte/${p.id}`)).json.renders.at(-1);
    assert.equal(stand.status, "fehlgeschlagen");
    assert.match(stand.fehler, /Guthaben/i);
  } finally { app.heygen.zustand.videoFehler = null; }
});

test("R-60 R-61 Paket mit Texten und ZIP", async () => {
  const p = await freigeben(app, await demoProjekt(app));
  const { json } = await app.api("GET", `/api/projekte/${p.id}/paket?format=youtube`);
  assert.equal(json.kapitel[0].zeit, "00:00");
  assert.ok(json.beschreibung.includes(json.kiHinweis));
  for (const q of p.quellen) assert.ok(json.beschreibung.includes(q.url));
  const zip = await app.api("GET", `/api/projekte/${p.id}/paket.zip?format=youtube`);
  const datei = join(app.ordner, "paket.zip");
  writeFileSync(datei, zip.bytes);
  const namen = JSON.parse(execFileSync("python3", ["-I", "-c", "import json,sys,zipfile;print(json.dumps(zipfile.ZipFile(sys.argv[1]).namelist()))", datei], { encoding: "utf8" }));
  for (const n of ["titel.txt", "beschreibung.txt", "linkedin.txt", "quellen.md", "einblendungen.txt"]) assert.ok(namen.includes(n), n);
});
