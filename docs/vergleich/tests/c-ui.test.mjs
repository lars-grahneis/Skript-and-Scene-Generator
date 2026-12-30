import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { H, szene } from "./basis.mjs";
const { APP, DEMO, TESTSCHLUESSEL, browser, demoProjekt, freigeben, starteApp, starteStatisch } = H;
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const BEREICHE = ["thema", "quellen", "skript", "szenen", "pruefung", "video", "lernlog"];
let app, b; before(async () => { b = await browser(); assert.ok(b, "Browser fehlt"); app = await starteApp(); }); after(async () => { await b?.close(); await app?.stopp(); });
const ui = (name, fn, o = {}) => test(name, async () => { const k = await b.newContext({ viewport: { width: 1280, height: 860 }, bypassCSP: !!o.csp }); const s = await k.newPage(); s.setDefaultTimeout(8000); try { await fn(s, (i) => s.getByTestId(i)); } finally { await k.close(); } });
const auf = async (s, p, x) => { await s.goto("about:blank"); await s.goto(`${app.basis}/#/projekt/${p.id}/${x}`); await s.getByTestId(`schritt-${x}`).waitFor(); await s.waitForTimeout(250); };
const gesichert = async (s) => { await s.waitForTimeout(1500); await s.locator('[data-testid="speicherstatus"][data-status="gespeichert"]').waitFor(); };

ui("R-73 Eingeschleustes HTML und gefährliche Links bleiben Text", async (s) => {
  let alarm = false; s.on("dialog", (d) => { alarm = true; d.dismiss(); }); const x = "<img src=x onerror=alert(1)><script>alert(2)</script>";
  const p = await demoProjekt(app, (q) => { q.thema.titel = x; q.quellen[0].titel = x; q.aussagen[0].text = x; q.fassungen.youtube.szenen[0].sprechtext = x; q.fassungen.youtube.szenen[0].einblendung = x; q.skript.abschnitte[0].text = x; });
  for (const t of BEREICHE) { await auf(s, p, t); assert.equal(await s.locator('img[src="x"]').count(), 0, t); assert.equal(await s.locator('a[href^="javascript:" i]').count(), 0); } await s.goto(app.basis); await s.waitForTimeout(300); assert.equal(alarm, false);
});
ui("R-81 Konflikt: Eingabe bleibt, Meldung erscheint", async (s, id) => {
  const p = await demoProjekt(app); await auf(s, p, "thema"); await app.api("PUT", `/api/projekte/${p.id}`, { ...p, thema: { ...p.thema, notizen: "von anderswo" } });
  await id("feld-notizen").fill("meine Eingabe"); await s.locator('[data-testid="speicherstatus"][data-status="fehler"]').waitFor(); assert.equal(await id("feld-notizen").inputValue(), "meine Eingabe"); assert.ok((await id("fehlermeldung").first().innerText()).length > 20);
  assert.equal((await app.api("GET", `/api/projekte/${p.id}`)).json.thema.notizen, "von anderswo");
});
ui("R-81 Schnelles Tippen verliert nichts", async (s, id) => {
  const p = await demoProjekt(app); await auf(s, p, "thema"); await id("feld-notizen").fill(""); await id("feld-notizen").pressSequentially("Das ist ein längerer Text, der in Etappen gespeichert wird.", { delay: 35 }); await gesichert(s);
  assert.equal((await app.api("GET", `/api/projekte/${p.id}`)).json.thema.notizen, "Das ist ein längerer Text, der in Etappen gespeichert wird.");
});
ui("R-82 Verschieben per Tastatur, Hinzufügen, Löschen", async (s, id) => {
  s.on("dialog", (d) => d.accept());
  const p = await demoProjekt(app); const z = p.fassungen.youtube.szenen; await auf(s, p, "szenen"); const n = z.length;
  const k = s.locator(`[data-testid="szene"][data-szene-id="${z[1].id}"]`).getByTestId("szene-hoch"); await k.focus(); await s.keyboard.press("Enter"); await s.waitForFunction((i) => document.querySelector('[data-testid="szene"]')?.dataset.szeneId === i, z[1].id);
  await id("szene-hinzufuegen").click(); await s.waitForFunction((x) => document.querySelectorAll('[data-testid="szene"]').length === x, n + 1);
  await s.locator(`[data-testid="szene"][data-szene-id="${z[0].id}"]`).getByTestId("szene-loeschen").click(); const ja = s.getByRole("button", { name: /^(ja|löschen|endgültig löschen)$/i }); await s.waitForTimeout(300); if ((await id("szene").count()) === n + 1) await ja.last().click(); await s.waitForFunction((x) => document.querySelectorAll('[data-testid="szene"]').length === x, n); await gesichert(s);
  const neu = (await app.api("GET", `/api/projekte/${p.id}`)).json.fassungen.youtube.szenen; assert.equal(neu[0].id, z[1].id); assert.ok(!neu.some((x) => x.id === z[0].id));
});
ui("R-82 Teilen an der mittleren Satzgrenze", async (s, id) => {
  const p = await demoProjekt(app, (q) => { q.fassungen.youtube.szenen = [szene({ id: "teil", sprechtext: "Eins. Hier steht der zweite Satz. Und hier folgt noch der dritte Satz." }), szene({ id: "ohne", sprechtext: "alpha beta gamma delta" })]; });
  await auf(s, p, "szenen"); for (const i of ["teil", "ohne"]) await s.locator(`[data-testid="szene"][data-szene-id="${i}"]`).getByTestId("szene-teilen").click(); await gesichert(s);
  assert.deepEqual((await app.api("GET", `/api/projekte/${p.id}`)).json.fassungen.youtube.szenen.map((x) => x.sprechtext.trim()), ["Eins. Hier steht der zweite Satz.", "Und hier folgt noch der dritte Satz.", "alpha beta", "gamma delta"]);
});
ui("R-83 Quellen neben Aussagen, kein Sammelknopf, Punkte benannt", async (s, id) => {
  const p = await demoProjekt(app); await auf(s, p, "pruefung"); assert.equal(await s.getByRole("button", { name: /alle (bestätigen|abhaken|prüfen)/i }).count(), 0); assert.ok((await s.locator(`a[href="${p.quellen[0].url}"]`).count()) > 0); assert.equal(await s.locator('[data-testid="offener-punkt"][data-code="aussage_ungeprueft"]').count(), p.aussagen.length);
});
ui("R-84 Render aus der Oberfläche mit Preisangabe", async (s, id) => {
  const p = await freigeben(app, await demoProjekt(app)); await auf(s, p, "video"); const n = app.heygen.renderAnfragen().length; await id("weg-studio").click(); await id("vorschau-laden").click(); await id("kosten").waitFor(); assert.match(await id("kosten").innerText(), /unbekannt/i); assert.equal(app.heygen.renderAnfragen().length, n);
  assert.match(await id("render-bestaetigen").innerText(), /unbekannt/i); await id("render-bestaetigen").click(); await id("render").first().waitFor(); assert.equal(app.heygen.renderAnfragen().length, n + 1);
});
ui("R-85 Fehlendes Programm: Hinweis auf Zwischenablage", async (s, id) => {
  const o = await starteApp({ ohne: ["claude"] }); try { const p = await demoProjekt(o); await s.goto(`${o.basis}/#/projekt/${p.id}/skript`); await id("ki-motor").waitFor(); const aus = await s.locator('[data-testid="ki-motor"] option[value="claude"]').isDisabled(); if (!aus) { await id("ki-motor").selectOption("claude"); if (await id("ki-start").isEnabled()) await id("ki-start").click(); await s.waitForTimeout(800); } assert.match(await s.locator("body").innerText(), /Zwischenablage/); const w = await id("ki-motor").inputValue(); assert.ok(aus || w === "zwischenablage" || /nicht (installiert|gefunden|verfügbar)/i.test(await s.locator("body").innerText())); } finally { await o.stopp(); }
});
ui("R-86 Lernlog anlegen", async (s, id) => { const p = await demoProjekt(app); await auf(s, p, "lernlog"); await id("lernlog-erkenntnis").fill("Kürzer einsteigen"); await id("lernlog-speichern").click(); await id("lernlog-eintrag").first().waitFor(); await gesichert(s); assert.equal((await app.api("GET", `/api/projekte/${p.id}`)).json.lernlog[0].erkenntnis, "Kürzer einsteigen"); });
for (const thema of ["dark", "light"]) ui(`R-89 Barrierefreiheit (axe, WCAG A/AA), ${thema}`, async (s, id) => {
  const p = await freigeben(app, await demoProjekt(app)); await s.goto(app.basis); await id("design-umschalter").waitFor(); if ((await s.locator("html").getAttribute("data-theme")) !== thema) await id("design-umschalter").click(); const m = [];
  for (const x of BEREICHE) { await auf(s, p, x); await s.waitForTimeout(300); await s.evaluate(AXE); const r = await s.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] })); m.push(...r.violations.map((v) => `${x}: ${v.id} (${v.nodes.length})`)); } assert.deepEqual(m, []);
}, { csp: true });
ui("R-89 375 Pixel ohne seitliches Scrollen", async (s) => { const p = await freigeben(app, await demoProjekt(app)); await s.setViewportSize({ width: 375, height: 740 }); for (const x of BEREICHE) { await auf(s, p, x); const [a, c] = await s.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]); assert.ok(a <= c + 1, `${x}: ${a} > ${c}`); } });
ui("R-93 Demo: Prüfregeln reagieren, KI und HeyGen sind aus", async (s, id) => {
  const d = await starteStatisch(join(APP, "dist-demo"), "/a/b/"); const fehler = []; s.on("pageerror", (e) => fehler.push(e.message));
  try { await s.goto(d.url); await id("demo-hinweis").waitFor(); if (!(await id("schritt-pruefung").isVisible())) await id("projekt-karte").first().click(); await id("schritt-skript").click(); await id("ki-motor").waitFor(); if (await id("ki-start").count()) assert.equal(await id("ki-start").isEnabled(), false);
    await id("schritt-pruefung").click(); await id("freigabe-status").waitFor(); assert.equal(await id("freigabe-status").getAttribute("data-freigegeben"), "false"); for (let i = 0; i < DEMO.aussagen.length; i++) await id("aussage-pruefen").nth(i).check(); await id("kein-patientenbezug").check(); await id("wortlaut-gelesen").check(); await s.locator('[data-testid="freigabe-status"][data-freigegeben="true"]').waitFor();
    await id("schritt-szenen").click(); await id("szene-sprechtext").first().fill("Geändert."); await id("schritt-pruefung").click(); await s.locator('[data-testid="freigabe-status"][data-freigegeben="false"]').waitFor(); assert.deepEqual(fehler, []); assert.ok(!d.anfragen.some((a) => a.includes("/api/"))); } finally { await d.stopp(); }
});
test("R-74 Kein Schlüssel und keine private Adresse im Build", () => {
  const alle = (o) => existsSync(o) ? readdirSync(o, { recursive: true }).map((d) => join(o, d)).filter((d) => statSync(d).isFile()) : []; const m = [...alle(join(APP, "dist-demo")), ...alle(join(APP, "dist"))]; assert.ok(m.length); for (const d of m) { const t = readFileSync(d, "latin1"); assert.ok(!t.includes(TESTSCHLUESSEL), d); assert.ok(!/[\w.]+@(gmail|gmx|web|outlook|uks)\./i.test(t), d); }
});
test("R-97 Workflows mit geringsten Rechten", () => {
  const o = join(APP, ".github/workflows"); const w = readdirSync(o).map((d) => readFileSync(join(o, d), "utf8")); for (const x of w) { assert.match(x, /permissions:/); assert.ok(!/write-all/.test(x)); } const pages = w.find((x) => x.includes("deploy-pages")); assert.match(pages, /pages:\s*write/); assert.ok(!/contents:\s*write/.test(pages));
});
test("R-04 Kein fester Repo-Name in Code und Workflows", () => {
  const aus = new Set(["node_modules", "dist", "dist-demo", "docs", "tests", ".git", "data"]); const l = [];
  const geh = (o) => { for (const e of readdirSync(o, { withFileTypes: true })) { if (aus.has(e.name) || /\.md$/.test(e.name)) continue; const d = join(o, e.name); e.isDirectory() ? geh(d) : e.isFile() && l.push(d); } }; geh(APP);
  for (const d of l) assert.ok(!/Skript-and-Scene-Generator/i.test(readFileSync(d, "latin1")), d);
});
