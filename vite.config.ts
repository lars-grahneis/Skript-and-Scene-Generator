import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const pfad = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Die Demo wird ohne eigenen Server ausgeliefert, deshalb steht die Richtlinie im HTML. */
const demoCsp = (): Plugin => ({
  name: "demo-csp",
  transformIndexHtml: () => [
    {
      tag: "meta",
      injectTo: "head-prepend",
      attrs: {
        "http-equiv": "Content-Security-Policy",
        content: "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
      },
    },
  ],
});

export default defineConfig(({ mode }) => {
  const demo = mode === "demo";
  return {
    root: pfad("./web"),
    base: "./",
    plugins: [react(), ...(demo ? [demoCsp()] : [])],
    define: { __DEMO__: JSON.stringify(demo) },
    resolve: { alias: { "@dienst": pfad(demo ? "./web/src/dienst/demo.ts" : "./web/src/dienst/http.ts") } },
    build: {
      outDir: pfad(demo ? "./dist-demo" : "./dist/web"),
      emptyOutDir: true,
      assetsInlineLimit: 0,
      modulePreload: { polyfill: false },
    },
  };
});
