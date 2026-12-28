import { status } from "./ai";
import { data } from "./store";
import { accessSync, constants, mkdirSync } from "node:fs";
console.log(
  "Node",
  process.version,
  Number(process.versions.node.split(".")[0]) >= 22
    ? "geeignet"
    : "Bitte Node 22 oder neuer installieren.",
);
const info = await status();
for (const name of ["claude", "codex"] as const)
  console.log(name, info[name].version ?? "nicht verfügbar");
console.log(
  "HeyGen-Schlüssel",
  info.heygen.schluesselVorhanden ? "vorhanden" : "fehlt",
);
try {
  mkdirSync(data, { recursive: true, mode: 0o700 });
  accessSync(data, constants.W_OK | constants.R_OK);
  console.log("Datenordner lesbar und beschreibbar", data);
} catch {
  console.error("Zugriff auf Datenordner fehlgeschlagen");
  process.exitCode = 1;
}
