import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AppFehler } from "../shared/fehler.ts";
import { pruefeKiAntwort, type KiAntwort } from "../shared/ki-schema.ts";
import type { Aufgabe, Motor } from "../shared/typen.ts";
import type { Konfiguration } from "./konfiguration.ts";
import { starte, type Ausgang } from "./programm.ts";

const NAME: Record<Motor, string> = { claude: "Claude", codex: "ChatGPT (Codex)" };

const kiFehler = (motor: Motor, grund: string) => {
  const kurz = grund.replace(/\s+/g, " ").trim().slice(0, 300);
  return new AppFehler(502, "ki_fehler", `${NAME[motor]} hat den Auftrag abgebrochen${kurz ? `: ${kurz}` : "."} Das Projekt wurde nicht verändert.`);
};
const ohneAntwort = () => new AppFehler(422, "ki_antwort_ungueltig", "Die KI hat keine verwendbare Antwort geliefert. Das Projekt wurde nicht verändert.");

type Beendet = Extract<Ausgang, { art: "beendet" }>;

function leseClaude(a: Beendet): unknown {
  let daten: unknown;
  try {
    daten = JSON.parse(a.ausgabe);
  } catch {
    throw kiFehler("claude", a.fehlerausgabe || a.ausgabe);
  }
  const ergebnis = (Array.isArray(daten) ? daten.findLast((e) => e?.type === "result") : daten) as Record<string, unknown> | null | undefined;
  if (typeof ergebnis !== "object" || ergebnis === null) throw ohneAntwort();
  if (ergebnis["is_error"] === true || a.code !== 0) {
    throw kiFehler("claude", typeof ergebnis["result"] === "string" ? ergebnis["result"] : a.fehlerausgabe);
  }
  if (ergebnis["structured_output"] == null) throw ohneAntwort();
  return ergebnis["structured_output"];
}

async function leseCodex(a: Beendet, datei: string): Promise<unknown> {
  if (a.code !== 0) throw kiFehler("codex", a.fehlerausgabe || a.ausgabe.slice(-300));
  try {
    return JSON.parse(await readFile(datei, "utf8"));
  } catch {
    throw ohneAntwort();
  }
}

export async function frageKi<A extends Aufgabe>(k: Konfiguration, motor: Motor, aufgabe: A, prompt: string, schema: object): Promise<KiAntwort[A]> {
  const basis = await mkdtemp(join(tmpdir(), "avatorium-ki-"));
  try {
    // Das Arbeitsverzeichnis bleibt leer. Schema und Antwort von Codex liegen daneben.
    const ordner = join(basis, "arbeit");
    await mkdir(ordner);
    const schemaDatei = join(basis, "schema.json");
    const antwortDatei = join(basis, "antwort.json");
    let argumente: string[];
    if (motor === "claude") {
      argumente = [
        "-p", "--output-format", "json", "--json-schema", JSON.stringify(schema),
        "--tools", "WebSearch", "--allowedTools", "WebSearch",
        "--strict-mcp-config", // ohne --mcp-config: keine Werkzeuge aus eigenen MCP-Servern
      ];
    } else {
      await writeFile(schemaDatei, JSON.stringify(schema));
      argumente = [
        "exec", "--sandbox", "read-only", "--skip-git-repo-check",
        ...(aufgabe === "quellen" ? ["--web-search", "live"] : []),
        "--output-schema", schemaDatei, "-o", antwortDatei, "-",
      ];
    }
    const a = await starte(k[motor], argumente, { eingabe: prompt, ordner, timeoutMs: k.kiTimeoutMs });
    if (a.art === "fehlt") throw new AppFehler(503, "motor_fehlt", `Das Programm für ${NAME[motor]} wurde nicht gefunden. Installiere es und melde dich dort an, oder nutze die Zwischenablage.`);
    if (a.art === "timeout") throw new AppFehler(504, "ki_timeout", `${NAME[motor]} hat nicht rechtzeitig geantwortet und wurde beendet. Das Projekt wurde nicht verändert.`);
    return pruefeKiAntwort(aufgabe, motor === "claude" ? leseClaude(a) : await leseCodex(a, antwortDatei));
  } finally {
    await rm(basis, { recursive: true, force: true });
  }
}
