import { existsSync } from "node:fs";

const server = new URL("../dist/server.mjs", import.meta.url);
if (!existsSync(server)) {
  console.error("Die App ist noch nicht gebaut. Bitte zuerst ausführen: npm run build");
  process.exit(1);
}
await import(server.href);
