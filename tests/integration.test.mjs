import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  starteApp,
  demoProjekt,
  speichern,
  freigeben,
  rendern,
  vorschau,
  PNG,
} from "./acceptance/helfer.mjs";
let app;
before(async () => {
  app = await starteApp({ umgebung: { AVATORIUM_KI_TIMEOUT_MS: "1200" } });
});
after(() => app?.stopp());
test("A lost response can only be retried explicitly with the original snapshot", async () => {
  let p = await freigeben(app, await demoProjekt(app));
  app.heygen.zustand.verbindungAbbrechen = true;
  const r = await rendern(app, p, "linkedin", "agent");
  app.heygen.zustand.verbindungAbbrechen = false;
  assert.equal(r.json.status, "unklar");
  const path = "/api/projekte/" + p.id;
  p = (await app.api("GET", path)).json;
  p.heygen.avatarId = "changed";
  await speichern(app, p);
  const retry = path + "/renders/" + r.json.id + "/wiederholen";
  assert.equal((await app.api("POST", retry)).json.status, "laeuft");
  const [a, b] = app.heygen.renderAnfragen().slice(-2);
  assert.equal(a.idem, b.idem);
  assert.equal(a.rohtext, b.rohtext);
  assert.equal((await app.api("POST", retry)).status, 409);
});
test("Image validation, locked histology, multipart assets and single use confirmation", async () => {
  let p = await demoProjekt(app);
  const path = "/api/projekte/" + p.id;
  const image = path + "/bilder?szeneId=" + p.fassungen.youtube.szenen[0].id;
  const headers = { "content-type": "image/png" };
  assert.equal(
    (await app.api("POST", image, PNG.subarray(0, 12), headers)).status,
    415,
  );
  p = (await app.api("POST", image, PNG, headers)).json;
  const first = (p) => p.fassungen.youtube.szenen[0];
  Object.assign(first(p).bild, {
    herkunft: "histologie",
    kiErzeugt: true,
    rechteGeklaert: true,
  });
  p = await speichern(app, p);
  first(p).bild.herkunft = "foto";
  p = await speichern(app, p);
  assert.equal(first(p).bild.herkunft, "histologie");
  p = (await app.api("POST", image, PNG, headers)).json;
  first(p).bild.rechteGeklaert = true;
  first(p).art = "bild";
  first(p).sprechtext = "";
  p.heygen.stimmeId = "voice_profi";
  p = await freigeben(app, await speichern(app, p));
  const v = await vorschau(app, p);
  assert.equal(v.json.kostenUsd, null);
  const scenes = v.json.anfrage.scenes;
  assert.match(scenes[0].source.asset_id, /^lokal:/);
  assert.equal(scenes[0].script, undefined);
  assert.equal(scenes[1].input.voice_settings.engine_settings.model, undefined);
  const send = () =>
    app.api("POST", path + "/heygen/render", {
      weg: "studio",
      bestaetigung: v.json.bestaetigung,
    });
  assert.equal((await send()).status, 202);
  assert.equal((await send()).status, 409);
  assert.match(
    app.heygen.renderAnfragen().at(-1).inhalt.scenes[0].source.asset_id,
    /^asset_/,
  );
});
test("CLI sandbox, timeout, malformed output and trust boundaries", async () => {
  const p = await demoProjekt(app),
    path = "/api/projekte/" + p.id;
  const ask = () =>
    app.api("POST", path + "/ki", { motor: "codex", aufgabe: "quellen" });
  app.kiModus({ haengen: true });
  assert.equal((await ask()).status, 504);
  app.kiModus({ antwort: { quellen: [{}] } });
  assert.equal((await ask()).status, 422);
  assert.deepEqual((await app.api("GET", path)).json, p);
  const call = app.kiAufrufe().at(-1);
  assert.deepEqual(call.ordnerInhalt, []);
  assert(!existsSync(call.ordner));
  assert(!call.umgebung.includes("HEYGEN_API_KEY"));
  assert(call.args.includes("live"));
  app.kiModus({
    antwort: {
      quellen: [
        { ...p.quellen[0], url: "https://example.org/new", geprueft: true },
      ],
    },
  });
  const added = (await ask()).json.quellen.at(-1);
  assert.equal(added.geprueft, false);
  assert.notEqual(added.id, p.quellen[0].id);
});
test("A changed payload invalidates a preview without contacting HeyGen", async () => {
  const p = await freigeben(app, await demoProjekt(app));
  const v = await vorschau(app, p);
  p.thema.titel = "Changed title";
  await speichern(app, p);
  const before = app.heygen.zustand.anfragen.length;
  const res = await app.api(
    "POST",
    "/api/projekte/" + p.id + "/heygen/render",
    { weg: "studio", bestaetigung: v.json.bestaetigung },
  );
  assert.equal(res.status, 409);
  assert.equal(app.heygen.zustand.anfragen.length, before);
});
