// Übersetzt die Diagnose im Speicher, damit sie auch vor dem ersten Build läuft.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const ordner = new URL("../node_modules/.cache/avatorium/", import.meta.url);
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL("../server/doctor.ts", import.meta.url))],
  bundle: true, platform: "node", format: "esm", target: "node22", write: false, logLevel: "warning",
});
mkdirSync(ordner, { recursive: true });
const datei = new URL("doctor.mjs", ordner);
writeFileSync(datei, outputFiles[0].contents);
await import(datei.href);
