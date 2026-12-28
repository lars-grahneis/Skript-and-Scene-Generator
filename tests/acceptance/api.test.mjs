import assert from "node:assert/strict";
import { request } from "node:http";
import { after, before, test } from "node:test";
import { DEMO, PNG, TESTSCHLUESSEL, demoProjekt, freigeben, speichern, starteApp } from "./helfer.mjs";

let app;
before(async () => { app = await starteApp(); });
after(() => app?.stopp());

const roh = (kopf, pfad = "/api/health", methode = "GET") => new Promise((ok, nein) => {
  const r = request({ host: "127.0.0.1", port: app.port, path: pfad, method: methode, headers: kopf }, (a) => { a.resume(); ok(a.statusCode); });
  r.on("error", nein); r.end();
});

test("R-10 R-11 Lebenszeichen und Status ohne Schlüssel", async () => {
  assert.equal((await app.api("GET", "/api/health")).json.name, "avatorium");
  const s = await app.api("GET", "/api/status");
  assert.equal(s.json.claude.verfuegbar, true);
  assert.equal(s.json.codex.verfuegbar, true);
  assert.equal(s.json.heygen.schluesselVorhanden, true);
  assert.ok(!s.text.includes(TESTSCHLUESSEL));
});

test("R-12 bis R-16 Projekt anlegen, lesen, auflisten, löschen", async () => {
  const neu = await app.api("POST", "/api/projekte", { thema: { titel: "Sepsis erkennen" } });
  assert.equal(neu.status, 201);
  assert.equal(neu.json.thema.sprache, "de");
  assert.equal(neu.json.thema.zielminuten, 6);
  assert.equal(neu.json.revision, 1);
  assert.ok((await app.api("GET", "/api/projekte")).json.some((p) => p.id === neu.json.id && p.titel === "Sepsis erkennen"));
  assert.equal((await app.api("GET", `/api/projekte/${neu.json.id}`)).json.id, neu.json.id);
  assert.equal((await app.api("DELETE", `/api/projekte/${neu.json.id}`)).status, 204);
  const weg = await app.api("GET", `/api/projekte/${neu.json.id}`);
  assert.equal(weg.status, 404);
  assert.equal(weg.json.fehler.code, "nicht_gefunden");
});

test("R-07 R-15 Demo-Inhalt speichern, veralteter Stand wird abgelehnt", async () => {
  const p = await demoProjekt(app);
  assert.equal(p.fassungen.youtube.szenen.length, DEMO.fassungen.youtube.szenen.length);
  const alt = structuredClone(p);
  p.thema.notizen = "neu";
  const neu = await speichern(app, p);
  assert.ok(neu.revision > alt.revision);
  alt.thema.notizen = "alt";
  const konflikt = await app.api("PUT", `/api/projekte/${alt.id}`, alt);
  assert.equal(konflikt.status, 409);
  assert.equal(konflikt.json.fehler.code, "veraltet");
  assert.equal((await app.api("GET", `/api/projekte/${alt.id}`)).json.thema.notizen, "neu");
});

test("R-17 R-30 R-35 Skript mit Claude", async () => {
  const p = await demoProjekt(app);
  const a = await app.api("POST", `/api/projekte/${p.id}/ki`, { motor: "claude", aufgabe: "skript" });
  assert.equal(a.status, 200, a.text);
  assert.ok(a.json.skript.abschnitte.some((x) => x.typ === "abruffrage"));
  assert.equal(a.json.aussagen[0].geprueft, false);
  const ruf = app.kiAufrufe().filter((x) => x.art === "claude").at(-1);
  assert.ok(ruf.args.includes("-p") || ruf.args.includes("--print"));
  assert.ok(!ruf.args.includes("--bare"));
  assert.ok(ruf.eingabe.includes(DEMO.thema.lernziel));
});

test("R-31 R-34 Szenen mit Codex", async () => {
  const p = await demoProjekt(app);
  const a = await app.api("POST", `/api/projekte/${p.id}/ki`, { motor: "codex", aufgabe: "szenen" });
  assert.equal(a.status, 200, a.text);
  assert.equal(a.json.fassungen.youtube.szenen.length, 3);
  assert.equal(new Set(a.json.fassungen.youtube.szenen.map((s) => s.id)).size, 3);
  assert.deepEqual(a.json.fassungen.linkedin, p.fassungen.linkedin);
  const ruf = app.kiAufrufe().filter((x) => x.art === "codex").at(-1);
  assert.equal(ruf.args[0], "exec");
  assert.ok(ruf.args.join(" ").includes("read-only"));
});

test("R-18 R-19 Zwischenablage", async () => {
  const p = await demoProjekt(app);
  const v = await app.api("GET", `/api/projekte/${p.id}/ki/prompt?aufgabe=quellen`);
  assert.ok(v.json.prompt.length > 100);
  assert.equal(typeof v.json.schema, "object");
  const antwort = 'Gern:\n```json\n{"quellen":[{"titel":"Eingefügt","art":"web","registernummer":"","stand":"2026","url":"https://example.org/x"}]}\n```\nViel Erfolg!';
  const a = await app.api("POST", `/api/projekte/${p.id}/ki/einfuegen`, { aufgabe: "quellen", antwort });
  assert.equal(a.status, 200, a.text);
  assert.equal(a.json.quellen.length, p.quellen.length + 1);
  assert.equal(a.json.quellen.at(-1).geprueft, false);
});

test("R-20 R-40 R-41 Prüfung sperrt und gibt frei", async () => {
  const p = await demoProjekt(app);
  const offen = (await app.api("GET", `/api/projekte/${p.id}/pruefung?format=youtube`)).json;
  assert.equal(offen.freigegeben, false);
  const codes = offen.offen.map((o) => o.code);
  assert.equal(codes.filter((c) => c === "aussage_ungeprueft").length, p.aussagen.length);
  assert.ok(codes.includes("patientenbezug_offen") && codes.includes("wortlaut_offen"));
  const gesperrt = await app.api("GET", `/api/projekte/${p.id}/heygen/prompt?format=youtube`);
  assert.equal(gesperrt.status, 409);
  assert.equal(gesperrt.json.fehler.code, "pruefung_offen");
  await freigeben(app, p);
  assert.deepEqual((await app.api("GET", `/api/projekte/${p.id}/pruefung?format=youtube`)).json, { freigegeben: true, offen: [] });
});

test("R-42 Änderung am Text hebt Bestätigungen auf", async () => {
  const p = await freigeben(app, await demoProjekt(app));
  p.aussagen[0].text += " Ergänzung.";
  p.fassungen.youtube.szenen[0].sprechtext += " Noch ein Satz.";
  const neu = await speichern(app, p);
  assert.equal(neu.aussagen[0].geprueft, false);
  assert.equal(neu.aussagen[1].geprueft, true);
  assert.equal(neu.pruefung.wortlautGelesen, false);
  assert.equal(neu.pruefung.keinPatientenbezug, true);
});

test("R-21 R-22 Bild hochladen und abrufen", async () => {
  const p = await demoProjekt(app);
  const s = p.fassungen.youtube.szenen[0].id;
  const a = await app.api("POST", `/api/projekte/${p.id}/bilder?szeneId=${s}&format=youtube`, PNG, { "content-type": "image/png" });
  assert.equal(a.status, 200, a.text);
  const { bild } = a.json.fassungen.youtube.szenen[0];
  assert.equal(bild.rechteGeklaert, false);
  const datei = await app.api("GET", `/api/projekte/${p.id}/medien/${bild.datei}`);
  assert.deepEqual(datei.bytes, PNG);
});

test("R-70 R-71 Fremde Hosts und Webseiten werden abgewiesen", async () => {
  assert.equal(await roh({ host: "boese.example" }), 403);
  assert.equal(await roh({ host: `localhost:${app.port}` }), 200);
  assert.equal((await app.api("POST", "/api/projekte", { thema: { titel: "X" } }, { origin: "https://boese.example" })).status, 403);
});

test("R-23 Projekte überstehen einen Neustart", async () => {
  const eins = await starteApp();
  const p = await demoProjekt(eins);
  await eins.stopp({ behalten: true });
  const zwei = await starteApp({ daten: eins.datenordner });
  try { assert.deepEqual((await zwei.api("GET", `/api/projekte/${p.id}`)).json, p); }
  finally { await zwei.stopp(); await eins.stopp(); }
});

test("R-33 Fehlendes Programm wird verständlich gemeldet", async () => {
  const ohne = await starteApp({ ohne: ["claude"] });
  try {
    assert.equal((await ohne.api("GET", "/api/status")).json.claude.verfuegbar, false);
    const p = await demoProjekt(ohne);
    const a = await ohne.api("POST", `/api/projekte/${p.id}/ki`, { motor: "claude", aufgabe: "skript" });
    assert.equal(a.status, 503);
    assert.equal(a.json.fehler.code, "motor_fehlt");
  } finally { await ohne.stopp(); }
});
