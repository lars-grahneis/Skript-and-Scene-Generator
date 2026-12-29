import assert from "node:assert/strict"; import { join } from "node:path"; import { after, before, test } from "node:test"; import { H, szene } from "../tests/basis.mjs";
const { APP, DEMO, PNG, browser, demoProjekt, speichern, starteApp, starteStatisch } = H;
let app, b; before(async () => { b = await browser(); app = await starteApp(); }); after(async () => { await b?.close(); await app?.stopp(); });
const seite = async (fn) => { const k = await b.newContext({ viewport: { width: 1280, height: 860 } }); const s = await k.newPage(); s.setDefaultTimeout(8000); try { await fn(s, (i) => s.getByTestId(i)); } finally { await k.close(); } };
test("K-41 Bildregeln mit wirklich hochgeladenen Bildern", async () => {
  const ids = ["ki1", "ohneq", "nichtanon", "rechte"];
  let p = await demoProjekt(app, (x) => { x.fassungen.youtube.szenen = [...ids.map((id) => szene({ id })), szene({ id: "leer", art: "bild" })]; x.fassungen.linkedin.szenen = []; x.aussagen[0].quellenIds = []; });
  for (const id of ids) { const a = await app.api("POST", `/api/projekte/${p.id}/bilder?szeneId=${id}&format=youtube`, PNG, { "content-type": "image/png" }); assert.ok(a.status < 300, `Upload ${a.status}`); p = a.json; }
  const g = { rechteGeklaert: true }, m = { ki1: { ...g, herkunft: "histologie", kiErzeugt: true, quelle: "Q", anonymisiert: true }, ohneq: { ...g, herkunft: "histologie", quelle: "", anonymisiert: true }, nichtanon: { ...g, herkunft: "histologie", quelle: "Q" }, rechte: { herkunft: "schema" } };
  for (const z of p.fassungen.youtube.szenen) if (m[z.id]) Object.assign(z.bild, m[z.id]);
  p = await speichern(app, p); const o = async (f) => (await app.api("GET", `/api/projekte/${p.id}/pruefung?format=${f}`)).json.offen; const y = await o("youtube");
  for (const [c, x] of [["ki_histologie", "ki1"], ["histologie_nachweis", "ohneq"], ["histologie_nachweis", "nichtanon"], ["bildrechte_offen", "rechte"], ["bild_fehlt", "leer"], ["aussage_ohne_beleg", p.aussagen[0].id]]) assert.ok(y.some((z) => z.code === c && z.bezug === x), `${c} ${x}`);
  assert.ok((await o("linkedin")).some((z) => z.code === "keine_szenen"));
});
test("K-85 Fehlendes Programm wird gesagt, Zwischenablage angeboten", () => seite(async (s, id) => {
  const o = await starteApp({ ohne: ["claude"] }); try { const p = await demoProjekt(o); await s.goto(`${o.basis}/#/projekt/${p.id}/skript`); await id("ki-motor").waitFor(); await s.waitForTimeout(500);
    const vorher = await s.locator("body").innerText(); if (!(await s.locator('[data-testid="ki-motor"] option[value="claude"]').isDisabled())) { await id("ki-motor").selectOption("claude"); await s.waitForTimeout(500); }
    const t = await s.locator("body").innerText(); const z = (vorher + "\n" + t).split("\n").filter((x) => /programm|installiert|gefunden|verfügbar|fehlt/i.test(x)); console.log("ANZEIGE", JSON.stringify(z)); assert.ok(z.length); assert.match(t, /Zwischenablage/); } finally { await o.stopp(); }
}));
test("K-93 Demo: Hinweis lokale Version, Prüfregeln reagieren", () => seite(async (s, id) => {
  const d = await starteStatisch(join(APP, "dist-demo"), "/a/b/"); const fehler = []; s.on("pageerror", (e) => fehler.push(e.message));
  try { await s.goto(d.url); await id("demo-hinweis").waitFor(); if (!(await id("schritt-pruefung").isVisible())) await id("projekt-karte").first().click(); await id("schritt-skript").click(); await s.waitForTimeout(400);
    console.log("KI-MOTOR IN DEMO", await id("ki-motor").count()); if (await id("ki-start").count()) assert.equal(await id("ki-start").isEnabled(), false); assert.match(await s.locator("body").innerText(), /lokale/i);
    await id("schritt-pruefung").click(); await id("freigabe-status").waitFor(); assert.equal(await id("freigabe-status").getAttribute("data-freigegeben"), "false"); for (let i = 0; i < DEMO.aussagen.length; i++) await id("aussage-pruefen").nth(i).check(); await id("kein-patientenbezug").check(); await id("wortlaut-gelesen").check(); await s.locator('[data-testid="freigabe-status"][data-freigegeben="true"]').waitFor();
    await id("schritt-video").click(); await s.waitForTimeout(400); assert.match(await s.locator("body").innerText(), /lokale/i);
    await id("schritt-szenen").click(); await id("szene-sprechtext").first().fill("Geändert."); await id("schritt-pruefung").click(); await s.locator('[data-testid="freigabe-status"][data-freigegeben="false"]').waitFor(); assert.deepEqual(fehler, []); assert.ok(!d.anfragen.some((a) => a.includes("/api/"))); } finally { await d.stopp(); }
}));
