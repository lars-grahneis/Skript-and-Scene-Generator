import { build } from "esbuild";
import { cpSync } from "node:fs";
const demo = process.argv[2] === "demo";
const outdir = demo ? "dist-demo" : "dist/web";
await build({
  entryPoints: ["src/app.tsx"],
  bundle: true,
  minify: true,
  outdir,
  define: { DEMO: JSON.stringify(demo) },
  loader: { ".woff2": "file" },
});
cpSync("src/index.html", outdir + "/index.html");
if (demo) cpSync("demo/medien", outdir + "/medien", { recursive: true });
else
  await build({
    entryPoints: ["src/server.ts"],
    platform: "node",
    bundle: true,
    format: "esm",
    packages: "external",
    outdir: "dist",
  });
