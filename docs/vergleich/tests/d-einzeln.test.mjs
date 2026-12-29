import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { H } from "./basis.mjs";
const { starteApp } = H;
test("R-03 Einstellungen aus .env, Umgebung hat Vorrang", async (t) => {
  const datei = join(H.APP, ".env"); if (existsSync(datei)) return t.skip(".env ist schon vorhanden");
  writeFileSync(datei, "HEYGEN_API_KEY=aus-datei\nHEYGEN_USD_PER_MINUTE=3\n");
  const { unlinkSync } = await import("node:fs");
  try {
    const x = await starteApp({ umgebung: { HEYGEN_API_KEY: undefined } });
    try { assert.equal((await x.api("GET", "/api/status")).json.heygen.schluesselVorhanden, true); assert.equal((await x.api("GET", "/api/heygen/avatare")).status >= 400, true); } finally { await x.stopp(); }
    const y = await starteApp(); try { assert.equal((await y.api("GET", "/api/heygen/avatare")).status, 200); } finally { await y.stopp(); }
  } finally { unlinkSync(datei); }
});
