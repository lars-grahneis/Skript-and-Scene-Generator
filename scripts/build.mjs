// Baut den Server mit esbuild und die Oberfläche mit Vite.
import { rmSync } from "node:fs";
import { build } from "esbuild";
import { build as vite } from "vite";

rmSync("dist", { recursive: true, force: true });
await build({
  entryPoints: ["server/index.ts"],
  outfile: "dist/server.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  logLevel: "warning",
});
await vite({ configFile: "vite.config.ts", mode: "production" });
