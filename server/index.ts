import { fileURLToPath } from "node:url";
import { baueApp } from "./app.ts";
import { ladeKonfiguration } from "./konfiguration.ts";
import { beendeLaufende } from "./programm.ts";

try {
  const k = ladeKonfiguration();
  const server = await baueApp(k, fileURLToPath(new URL("./web", import.meta.url)));
  server.on("error", (e: NodeJS.ErrnoException) => {
    console.error(e.code === "EADDRINUSE" ? `Port ${k.port} ist belegt. Beende das andere Programm oder setze AVATORIUM_PORT.` : `Der Server startet nicht: ${e.message}`);
    process.exit(1);
  });
  server.listen(k.port, "127.0.0.1", () => console.log(`Avatorium läuft: http://127.0.0.1:${k.port}  (Beenden mit Strg+C)`));
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}

process.on("exit", beendeLaufende);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => process.exit(0));
