import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { APP, DEMO, browser, demoProjekt, starteApp, starteStatisch } from "./helfer.mjs";

let app;
let b;
before(async () => { b = await browser(); if (b) app = await starteApp(); });
after(async () => { await b?.close(); await app?.stopp(); });

const pruefe = (name, fn) => test(name, async (t) => {
  if (!b) return t.skip("Kein Playwright mit Chromium gefunden. Bitte im Abschlussbericht nennen.");
  const kontext = await b.newContext({ viewport: { width: 1280, height: 860 } });
  const seite = await kontext.newPage();
  seite.setDefaultTimeout(8000);
  try { await fn(seite, (id) => seite.getByTestId(id)); } finally { await kontext.close(); }
});
const gespeichert = (seite) => seite.locator('[data-testid="speicherstatus"][data-status="gespeichert"]').waitFor();

pruefe("R-80 R-81 Projekt anlegen, bearbeiten, neu laden", async (seite, id) => {
  await seite.goto(app.basis);
  await id("projekt-neu-titel").fill("Anämie abklären");
  await id("projekt-neu").click();
  await id("feld-lernziel").fill("Du kannst eine Anämie einordnen.");
  await id("feld-notizen").fill("Notiz");
  await seite.waitForTimeout(1500);
  await gespeichert(seite);
  assert.match(seite.url(), /#\/projekt\/[a-z0-9-]+\/thema$/);
  await seite.reload();
  await id("feld-lernziel").waitFor();
  assert.equal(await id("feld-lernziel").inputValue(), "Du kannst eine Anämie einordnen.");
});

pruefe("R-85 Zwischenablage in der Oberfläche", async (seite, id) => {
  const p = await demoProjekt(app);
  await seite.goto(`${app.basis}/#/projekt/${p.id}/quellen`);
  await id("ki-motor").selectOption("zwischenablage");
  if (await id("ki-start").isVisible()) await id("ki-start").click();
  await id("ki-prompt").waitFor();
  await id("ki-antwort").fill('{"quellen":[{"titel":"Aus der Zwischenablage","art":"web","registernummer":"","stand":"","url":"https://example.org/z"}]}');
  await id("ki-einfuegen").click();
  await seite.waitForFunction((n) => document.querySelectorAll('[data-testid="quelle"]').length === n, p.quellen.length + 1);
});

pruefe("R-82 Szenen verschieben und teilen", async (seite, id) => {
  const p = await demoProjekt(app);
  const [erste, zweite] = p.fassungen.youtube.szenen;
  await seite.goto(`${app.basis}/#/projekt/${p.id}/szenen`);
  const karte = (s) => seite.locator(`[data-testid="szene"][data-szene-id="${s.id}"]`);
  await karte(erste).getByTestId("szene-runter").click();
  await seite.waitForFunction((x) => document.querySelector('[data-testid="szene"]')?.dataset.szeneId === x, zweite.id);
  await karte(erste).getByTestId("szene-teilen").click();
  await seite.waitForFunction((n) => document.querySelectorAll('[data-testid="szene"]').length === n, p.fassungen.youtube.szenen.length + 1);
  await seite.waitForTimeout(1500);
  await gespeichert(seite);
  const neu = (await app.api("GET", `/api/projekte/${p.id}`)).json.fassungen.youtube.szenen;
  assert.equal(neu[0].id, zweite.id);
  assert.equal(`${neu[1].sprechtext} ${neu[2].sprechtext}`.replace(/\s+/g, " "), erste.sprechtext);
  await id("format-linkedin").click();
  await seite.waitForFunction((n) => document.querySelectorAll('[data-testid="szene"]').length === n, p.fassungen.linkedin.szenen.length);
});

pruefe("R-83 R-84 Prüfung freigeben und Prompt erhalten", async (seite, id) => {
  const p = await demoProjekt(app);
  await seite.goto(`${app.basis}/#/projekt/${p.id}/pruefung`);
  await id("freigabe-status").waitFor();
  assert.equal(await id("freigabe-status").getAttribute("data-freigegeben"), "false");
  assert.equal(await id("aussage-pruefen").count(), p.aussagen.length);
  for (let i = 0; i < p.aussagen.length; i++) await id("aussage-pruefen").nth(i).check();
  await id("kein-patientenbezug").check();
  await id("wortlaut-gelesen").check();
  await seite.locator('[data-testid="freigabe-status"][data-freigegeben="true"]').waitFor();
  await id("schritt-video").click();
  await seite.waitForFunction((t) => { const e = document.querySelector('[data-testid="heygen-prompt"]'); return (e?.value ?? e?.textContent ?? "").includes(t); }, p.fassungen.youtube.szenen[0].sprechtext);
});

pruefe("R-88 Dunkles und helles Thema, Wahl bleibt gespeichert", async (seite, id) => {
  await seite.goto(app.basis);
  await id("design-umschalter").waitFor();
  assert.equal(await seite.locator("html").getAttribute("data-theme"), "dark");
  await id("design-umschalter").click();
  assert.equal(await seite.locator("html").getAttribute("data-theme"), "light");
  await seite.reload();
  await id("design-umschalter").waitFor();
  assert.equal(await seite.locator("html").getAttribute("data-theme"), "light");
});

pruefe("R-91 R-92 R-93 Demo läuft statisch unter einem Unterpfad", async (seite, id) => {
  const ordner = join(APP, "dist-demo");
  assert.ok(existsSync(join(ordner, "index.html")), 'Zuerst "npm run build:demo" ausführen.');
  const s = await starteStatisch(ordner);
  const fremd = [];
  seite.on("request", (r) => { if (!r.url().startsWith(s.url) && !/^(data|blob):/.test(r.url())) fremd.push(r.url()); });
  try {
    await seite.goto(s.url);
    await id("demo-hinweis").waitFor();
    if (!(await id("schritt-szenen").isVisible())) await id("projekt-karte").first().click();
    for (const b of ["thema", "quellen", "skript", "szenen", "pruefung", "video", "lernlog"]) await id(`schritt-${b}`).click();
    await id("schritt-szenen").click();
    await id("szene").first().waitFor();
    assert.equal(await id("szene").count(), DEMO.fassungen.youtube.szenen.length);
    assert.deepEqual(fremd, []);
    assert.ok(!s.anfragen.some((a) => a.includes("/api/")));
  } finally { await s.stopp(); }
});
