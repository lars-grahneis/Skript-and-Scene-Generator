import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { H, bild, szene, wort } from "./basis.mjs";
const { DEMO, PNG, TESTSCHLUESSEL, demoProjekt, freigeben, speichern, starteApp } = H;
let app;
before(async () => { app = await starteApp({ umgebung: { ANTHROPIC_API_KEY: "a", ANTHROPIC_AUTH_TOKEN: "a", OPENAI_API_KEY: "a", CODEX_API_KEY: "a" } }); });
after(() => app?.stopp());
const hole = async (p) => (await app.api("GET", `/api/projekte/${p.id}`)).json;
const codes = async (p, f = "youtube") => (await app.api("GET", `/api/projekte/${p.id}/pruefung?format=${f}`)).json.offen;
const ki = (p, x) => app.api("POST", `/api/projekte/${p.id}/ki`, { motor: "claude", ...x });
const dateien = (o) => readdirSync(o, { recursive: true }).map((d) => join(o, d)).filter((d) => statSync(d).isFile());

test("R-13 Leerer Titel wird abgelehnt", async () => {
  for (const titel of ["", "   ", "x".repeat(201)]) {
    const a = await app.api("POST", "/api/projekte", { thema: { titel } });
    assert.equal(a.status, 400); assert.equal(a.json.fehler.code, "ungueltig");
  }
});
test("R-15 Ungültige Form wird abgelehnt, nichts geändert", async () => {
  const p = await demoProjekt(app);
  for (const f of [(x) => (x.thema.zielminuten = 99), (x) => (x.thema.sprache = "fr"), (x) => (x.quellen[0].url = "javascript:alert(1)"), (x) => (x.aussagen = "nein"), (x) => delete x.fassungen]) {
    const x = structuredClone(p); f(x);
    const a = await app.api("PUT", `/api/projekte/${p.id}`, x);
    assert.equal(a.status, 400, f.toString()); assert.equal(a.json.fehler.code, "ungueltig");
  }
  assert.deepEqual(await hole(p), p);
});
test("R-15 Renders und Anlagedatum sind nicht von außen änderbar", async () => {
  const p = await demoProjekt(app); const x = structuredClone(p);
  x.erstelltAm = "2000-01-01T00:00:00.000Z";
  x.renders = [{ id: "r1", format: "youtube", weg: "studio", status: "fertig", idempotencyKey: "k", sessionId: null, videoId: null, gestartetAm: "", dauerGeschaetzt: 1, dauerEcht: 1, kostenGeschaetztUsd: null, fehler: null, dateien: { video: null, untertitel: null } }];
  await app.api("PUT", `/api/projekte/${p.id}`, x);
  const n = await hole(p); assert.deepEqual(n.renders, []); assert.equal(n.erstelltAm, p.erstelltAm);
});
test("R-05 Unbekannte Felder werden nicht gespeichert", async () => {
  const p = await demoProjekt(app);
  await app.api("PUT", `/api/projekte/${p.id}`, { ...p, geheim: "fremdfeld" });
  assert.ok(!JSON.stringify(await hole(p)).includes("fremdfeld"));
});
test("R-16 Löschen entfernt auch Medien", async () => {
  const p = await demoProjekt(app);
  const marke = Buffer.concat([PNG, Buffer.from("LOESCHMICH")]);
  await app.api("POST", `/api/projekte/${p.id}/bilder?szeneId=${p.fassungen.youtube.szenen[0].id}&format=youtube`, marke, { "content-type": "image/png" });
  assert.ok(dateien(app.datenordner).some((d) => readFileSync(d).includes("LOESCHMICH")));
  await app.api("DELETE", `/api/projekte/${p.id}`);
  assert.ok(!dateien(app.datenordner).some((d) => readFileSync(d).includes("LOESCHMICH")));
});
test("R-19 Unbrauchbare Antwort ändert nichts", async () => {
  const p = await demoProjekt(app);
  for (const antwort of ["kein JSON", "{}", '{"abschnitte":"x","aussagen":[]}']) {
    const a = await app.api("POST", `/api/projekte/${p.id}/ki/einfuegen`, { aufgabe: "skript", antwort });
    assert.equal(a.status, 422, antwort); assert.equal(a.json.fehler.code, "ki_antwort_ungueltig");
  }
  assert.deepEqual(await hole(p), p);
});
test("R-21 Bildprüfung nach Inhalt, Typ und Größe", async () => {
  const p = await demoProjekt(app); const u = `/api/projekte/${p.id}/bilder?szeneId=${p.fassungen.youtube.szenen[0].id}&format=youtube`;
  assert.equal((await app.api("POST", u, Buffer.from("<svg onload=alert(1)>"), { "content-type": "image/png" })).status, 415);
  assert.equal((await app.api("POST", u, PNG, { "content-type": "image/svg+xml" })).status, 415);
  const gross = await app.api("POST", u, Buffer.concat([PNG, Buffer.alloc(33 * 1024 * 1024)]), { "content-type": "image/png" }).catch(() => ({ status: 413 }));
  assert.equal(gross.status, 413);
  assert.equal((await hole(p)).fassungen.youtube.szenen[0].bild, null);
});
test("R-23 Beschädigte Datei stört andere Projekte nicht", async () => {
  const eins = await starteApp(); const a = await demoProjekt(eins); const b = await demoProjekt(eins);
  await eins.stopp({ behalten: true });
  const ziel = dateien(eins.datenordner).filter((d) => d.endsWith(".json") && readFileSync(d, "utf8").includes(`"${a.id}"`) && !readFileSync(d, "utf8").includes(b.id));
  assert.ok(ziel.length); for (const d of ziel) writeFileSync(d, '{"kaputt":');
  const zwei = await starteApp({ daten: eins.datenordner });
  try { const l = await zwei.api("GET", "/api/projekte"); assert.equal(l.status, 200); assert.ok(l.json.some((x) => x.id === b.id)); assert.equal((await zwei.api("GET", `/api/projekte/${b.id}`)).status, 200); }
  finally { await zwei.stopp(); await eins.stopp(); }
});
test("R-30 Claude nur mit Websuche", async () => {
  const p = await demoProjekt(app); await ki(p, { aufgabe: "skript" });
  const { args } = app.kiAufrufe().filter((x) => x.art === "claude").at(-1);
  const nach = (...n) => { const i = args.findIndex((a) => n.some((x) => a === x || a.startsWith(`${x}=`))); return i < 0 ? null : args[i].includes("=") ? args[i].split("=")[1] : args[i + 1]; };
  assert.equal(nach("--tools"), "WebSearch"); assert.equal(nach("--allowedTools", "--allowed-tools"), "WebSearch"); assert.equal(nach("--output-format"), "json");
  assert.ok(!args.some((a) => /dangerously|bypass/i.test(a)));
});
test("R-31 Codex: striktes Schema, Websuche nur bei Quellen", async () => {
  const p = await demoProjekt(app);
  for (const aufgabe of ["quellen", "skript", "szenen", "kurzfassung"]) assert.equal((await ki(p, { motor: "codex", aufgabe })).status, 200, aufgabe);
  const rufe = app.kiAufrufe().filter((x) => x.art === "codex").slice(-4);
  const streng = (s) => { if (s?.type === "object" || s?.properties) { assert.equal(s.additionalProperties, false); assert.deepEqual([...(s.required ?? [])].sort(), Object.keys(s.properties).sort()); Object.values(s.properties).forEach(streng); } if (s?.items) streng(s.items); };
  rufe.forEach((r) => streng(r.schema));
  const web = rufe.map((r) => r.args.join(" ").replaceAll("=", " ").includes("--web-search live"));
  assert.deepEqual(web, [true, false, false, false]);
});
test("R-32 Umgebung, Eingabe und Arbeitsordner sind abgeschottet", async () => {
  const p = await demoProjekt(app, (x) => { x.thema.notizen = '$(touch gehackt) `id` "; rm -rf x'; });
  await ki(p, { aufgabe: "skript" });
  const r = app.kiAufrufe().at(-1);
  for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "OPENAI_API_KEY", "CODEX_API_KEY", "HEYGEN_API_KEY"]) assert.ok(!r.umgebung.includes(k), k);
  assert.ok(r.eingabe.includes("$(touch gehackt)")); assert.ok(!r.args.join(" ").includes("gehackt"));
  assert.deepEqual(r.ordnerInhalt, []); assert.notEqual(r.ordner, H.APP); assert.ok(!existsSync(r.ordner));
});
test("R-33 Absturz, gemeldeter Fehler und falsches Format", async () => {
  const p = await demoProjekt(app);
  try {
    for (const [modus, motor, status, code] of [[{ absturz: true }, "claude", 502, "ki_fehler"], [{ absturz: true }, "codex", 502, "ki_fehler"], [{ istFehler: true }, "claude", 502, "ki_fehler"], [{ antwort: { falsch: 1 } }, "claude", 422, "ki_antwort_ungueltig"], [{ antwort: { falsch: 1 } }, "codex", 422, "ki_antwort_ungueltig"]]) {
      app.kiModus(modus); const a = await ki(p, { motor, aufgabe: "skript" });
      assert.equal(a.status, status, JSON.stringify(modus) + motor); assert.equal(a.json.fehler.code, code);
    }
  } finally { app.kiModus({}); }
  assert.deepEqual(await hole(p), p);
});
test("R-33 Zeitüberschreitung beendet das Unterprogramm", async () => {
  const x = await starteApp({ umgebung: { AVATORIUM_KI_TIMEOUT_MS: "1500" } });
  try {
    const p = await demoProjekt(x); x.kiModus({ haengen: true });
    const a = await x.api("POST", `/api/projekte/${p.id}/ki`, { motor: "claude", aufgabe: "skript" });
    assert.equal(a.status, 504); assert.equal(a.json.fehler.code, "ki_timeout");
    await new Promise((r) => setTimeout(r, 1000));
    const { pid } = x.kiAufrufe().at(-1); let lebt = true; try { process.kill(pid, 0); } catch { lebt = false; }
    if (lebt) { const s = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1][0]; lebt = s !== "Z"; }
    assert.equal(lebt, false);
  } finally { await x.stopp(); }
});
test("R-34 Quellen anhängen ohne Dubletten", async () => {
  const p = await demoProjekt(app);
  await ki(p, { aufgabe: "quellen" }); const a = await ki(p, { aufgabe: "quellen" });
  assert.equal(a.json.quellen.length, p.quellen.length + 1); assert.deepEqual(a.json.quellen.slice(0, 4).map((q) => q.id), p.quellen.map((q) => q.id));
});
test("R-34 Einzelne Szene behält ID und Bild, Kurzfassung lässt YouTube stehen", async () => {
  let p = await demoProjekt(app); const s = p.fassungen.linkedin.szenen[1];
  p = (await app.api("POST", `/api/projekte/${p.id}/bilder?szeneId=${s.id}&format=linkedin`, PNG, { "content-type": "image/png" })).json;
  const a = (await ki(p, { aufgabe: "szene", format: "linkedin", szeneId: s.id })).json;
  const n = a.fassungen.linkedin.szenen; assert.equal(n[1].id, s.id); assert.deepEqual(n[1].bild, p.fassungen.linkedin.szenen[1].bild); assert.notEqual(n[1].sprechtext, s.sprechtext); assert.equal(n[0].sprechtext, p.fassungen.linkedin.szenen[0].sprechtext);
  const k = (await ki(p, { aufgabe: "kurzfassung" })).json; assert.equal(k.fassungen.linkedin.szenen.length, 3); assert.deepEqual(k.fassungen.youtube, p.fassungen.youtube);
});
test("R-35 KI kann nichts selbst bestätigen", async () => {
  const p = await demoProjekt(app); const q = p.quellen[0].id;
  try {
    app.kiModus({ antwort: { abschnitte: [{ typ: "fazit", text: "x" }], aussagen: [{ id: "boese", text: "A", quellenIds: [q, "erfunden"], geprueft: true }] } });
    const a = await ki(p, { aufgabe: "skript" });
    if (a.status === 200) { assert.equal(a.json.aussagen[0].geprueft, false); assert.deepEqual(a.json.aussagen[0].quellenIds, [q]); assert.notEqual(a.json.aussagen[0].id, "boese"); }
    else { assert.equal(a.status, 422); assert.deepEqual(await hole(p), p); }
    app.kiModus({ antwort: { abschnitte: [{ typ: "fazit", text: "x" }], aussagen: [{ text: "A", quellenIds: [q, "erfunden"] }] } });
    assert.deepEqual((await ki(p, { aufgabe: "skript" })).json.aussagen[0].quellenIds, [q]);
  } finally { app.kiModus({}); }
});
test("R-36 Prompts enthalten Angaben und Regeln", async () => {
  const p = await demoProjekt(app); const { prompt } = (await app.api("GET", `/api/projekte/${p.id}/ki/prompt?aufgabe=skript`)).json;
  for (const t of [p.thema.zielgruppe, p.thema.lernziel, p.thema.notizen, p.quellen[0].id, p.quellen[0].titel]) assert.ok(prompt.includes(t), t);
  for (const r of [/Registernummer/i, /Patient/i, /Morphologie/i, /Abruffrage/i, /histolog/i]) assert.match(prompt, r);
});
test("R-41 Bildregeln und Beleg", async () => {
  const s = [szene({ id: "ki1", bild: bild({ herkunft: "histologie", kiErzeugt: true, quelle: "Q", anonymisiert: true }) }), szene({ id: "ohneq", bild: bild({ herkunft: "histologie", quelle: "", anonymisiert: true }) }), szene({ id: "nichtanon", bild: bild({ herkunft: "histologie", quelle: "Q" }) }), szene({ id: "rechte", bild: bild({ rechteGeklaert: false }) }), szene({ id: "leer", art: "bild" })];
  const p = await demoProjekt(app, (x) => { x.fassungen.youtube.szenen = s; x.fassungen.linkedin.szenen = []; x.aussagen[0].quellenIds = []; });
  const o = await codes(p); const hat = (c, b) => o.some((x) => x.code === c && x.bezug === b);
  assert.ok(hat("ki_histologie", "ki1")); assert.ok(hat("histologie_nachweis", "ohneq")); assert.ok(hat("histologie_nachweis", "nichtanon")); assert.ok(hat("bildrechte_offen", "rechte")); assert.ok(hat("bild_fehlt", "leer")); assert.ok(hat("aussage_ohne_beleg", p.aussagen[0].id));
  assert.ok((await codes(p, "linkedin")).some((x) => x.code === "keine_szenen"));
});
test("R-41 Aussage verliert den Beleg, wenn die Quelle gelöscht wird", async () => {
  let p = await freigeben(app, await demoProjekt(app)); p.quellen = p.quellen.filter((q) => q.id !== "q4");
  const a = await app.api("PUT", `/api/projekte/${p.id}`, p);
  assert.equal(a.status, 200); assert.ok((await codes(p)).some((x) => x.code === "aussage_ohne_beleg"));
});
test("R-42 Neue Aussage kann nicht geprüft angelegt werden", async () => {
  const p = await freigeben(app, await demoProjekt(app)); p.aussagen.push({ id: "neu1", text: "Neu", quellenIds: ["q1"], geprueft: true });
  assert.equal((await speichern(app, p)).aussagen.at(-1).geprueft, false);
});
test("R-42 Reihenfolge, Einblendung und Löschen heben den Wortlaut auf", async () => {
  for (const f of [(z) => z.reverse(), (z) => (z[0].einblendung = "anders"), (z) => z.pop()]) {
    const p = await freigeben(app, await demoProjekt(app)); f(p.fassungen.linkedin.szenen);
    assert.equal((await speichern(app, p)).pruefung.wortlautGelesen, false, f.toString());
  }
});
test("R-42 KI-Änderung hebt den Wortlaut auf, Notiz und Regie nicht", async () => {
  let p = await freigeben(app, await demoProjekt(app)); p.thema.notizen = "x"; p.fassungen.youtube.szenen[0].regie = "neu"; p = await speichern(app, p);
  assert.equal(p.pruefung.wortlautGelesen, true); assert.equal((await ki(p, { aufgabe: "szenen" })).json.pruefung.wortlautGelesen, false);
});
test("R-42 Geänderte Quelle gilt nicht mehr als geprüft", async () => {
  let p = await demoProjekt(app); p.quellen.forEach((q) => (q.geprueft = true)); p = await speichern(app, p); assert.equal(p.quellen[0].geprueft, true);
  p.quellen[0].stand = "2030"; p = await speichern(app, p); assert.equal(p.quellen[0].geprueft, false); assert.equal(p.quellen[1].geprueft, true);
});
test("R-70 Nur auf 127.0.0.1 erreichbar", async () => {
  const ip = Object.values(networkInterfaces()).flat().find((i) => i.family === "IPv4" && !i.internal)?.address;
  assert.ok(ip, "keine zweite Schnittstelle zum Prüfen");
  await assert.rejects(fetch(`http://${ip}:${app.port}/api/health`, { signal: AbortSignal.timeout(2000) }));
});
test("R-71 Formular-Typen und CORS", async () => {
  const a = await app.api("POST", "/api/projekte", '{"thema":{"titel":"CSRF"}}', { "content-type": "text/plain" }); assert.equal(a.status, 415);
  const c = await app.api("GET", "/api/projekte", undefined, { origin: "https://boese.example" }); assert.equal(c.kopf.get("access-control-allow-origin"), null);
});
test("R-72 Keine Pfade aus dem Datenordner heraus", async () => {
  const p = await demoProjekt(app); writeFileSync(join(app.ordner, "geheim.txt"), "GEHEIM"); writeFileSync(join(app.datenordner, "geheim.txt"), "GEHEIM");
  for (const u of [`/api/projekte/${p.id}/medien/..%2F..%2Fgeheim.txt`, `/api/projekte/${p.id}/medien/..%2F..%2F..%2Fgeheim.txt`, "/api/projekte/..%2F..%2Fgeheim.txt", "/..%2F..%2Fgeheim.txt", "/%2e%2e/%2e%2e/geheim.txt", `/api/projekte/${p.id}/medien/%2Fetc%2Fpasswd`]) {
    const a = await app.api("GET", u); assert.ok(!a.text.includes("GEHEIM") && !a.text.includes("root:"), u);
  }
});
test("R-73 Content-Security-Policy ohne unsafe-inline für Skripte", async () => {
  const c = (await app.api("GET", "/")).kopf.get("content-security-policy") ?? ""; const s = c.match(/script-src[^;]*/)?.[0] ?? c.match(/default-src[^;]*/)?.[0];
  assert.ok(s); assert.ok(!s.includes("unsafe-inline") && !s.includes("*"));
});
test("R-73 KI kann keinen gefährlichen Link einschleusen", async () => {
  const p = await demoProjekt(app);
  try {
    app.kiModus({ antwort: { quellen: [{ titel: "Falle", art: "web", registernummer: "", stand: "", url: "javascript:alert(1)" }] } });
    const a = await ki(p, { aufgabe: "quellen" }); assert.ok([200, 422].includes(a.status)); assert.ok(!JSON.stringify(await hole(p)).includes("javascript:"));
  } finally { app.kiModus({}); }
});
