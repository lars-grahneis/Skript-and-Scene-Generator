// Aufruf: node auswertung.mjs <Ordner der gebauten App> [Ergebnisdatei.json]
// Zählt eine Anforderung als erfüllt, wenn alle verdeckten Tests mit ihrer ersten R-Nummer bestehen.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const hier = dirname(fileURLToPath(import.meta.url)); const app = resolve(process.argv[2]); const start = process.env.STARTSTAND ?? "/home/user/Skript-and-Scene-Generator";
const lauf = (dateien) => new Promise((ok) => { let o = ""; const k = spawn(process.execPath, ["--test", "--test-reporter=tap", ...dateien], { env: { ...process.env, AVATORIUM_APP_DIR: app, STARTSTAND: start } }); k.stdout.on("data", (d) => (o += d)); k.on("close", () => ok([...o.matchAll(/^(not ok|ok) \d+ - (.*)$/gm)].map((m) => ({ name: m[2].replace(/ # SKIP.*/, ""), ok: m[1] === "ok" && !m[2].includes("# SKIP") })))); });
const v = (n) => join(hier, n); const a = (n) => join(start, "tests/acceptance", n);
const [v1, offen] = await Promise.all([lauf(["a-api", "b-heygen", "c-ui"].map((n) => v(`${n}.test.mjs`))), lauf(["api", "heygen", "ui", "repo"].map((n) => a(`${n}.test.mjs`)))]);
const verdeckt = [...v1, ...(await lauf([v("d-einzeln.test.mjs")]))];
const nach = {}; for (const t of verdeckt) { const r = t.name.match(/R-\d+/)?.[0] ?? "Start"; (nach[r] ??= []).push(t.ok); }
const erfuellt = Object.entries(nach).filter(([, l]) => l.every(Boolean)).map(([r]) => r); const z = (l) => `${l.filter((t) => t.ok).length}/${l.length}`;
const e = { app, datum: new Date().toISOString(), primaer: { erfuellt: erfuellt.length, von: Object.keys(nach).length, prozent: Math.round((erfuellt.length / Object.keys(nach).length) * 1000) / 10 }, verdeckt: z(verdeckt), offen: z(offen), fehlgeschlagen: { verdeckt: verdeckt.filter((t) => !t.ok).map((t) => t.name), offen: offen.filter((t) => !t.ok).map((t) => t.name) } };
console.log(JSON.stringify(e, null, 2)); if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(e, null, 2));
