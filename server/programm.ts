import { spawn, type ChildProcess } from "node:child_process";
import type { Konfiguration } from "./konfiguration.ts";
import type { ProgrammStatus } from "../shared/typen.ts";

/** R-32: Mit diesen Variablen würden die Programme nach Verbrauch abrechnen statt über das Abo. */
const ENTFERNT = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "OPENAI_API_KEY", "CODEX_API_KEY", "HEYGEN_API_KEY"];

const umgebung = () => {
  const env = { ...process.env };
  for (const name of Object.keys(env)) if (ENTFERNT.includes(name.toUpperCase())) delete env[name];
  return env;
};

const AUSGABE_GRENZE = 20 * 1024 * 1024;
const laufende = new Set<ChildProcess>();

/** Beendet das Programm samt Kindprozessen. */
function toete(kind: ChildProcess) {
  if (kind.pid === undefined) return;
  try {
    if (process.platform === "win32") kind.kill("SIGKILL");
    else process.kill(-kind.pid, "SIGKILL");
  } catch {
    /* schon beendet */
  }
}

export const beendeLaufende = () => laufende.forEach(toete);

export type Ausgang =
  | { art: "fehlt" }
  | { art: "timeout" }
  | { art: "beendet"; code: number | null; ausgabe: string; fehlerausgabe: string };

/** Startet ein Programm ohne Shell. Der Text geht über die Standardeingabe. */
export function starte(programm: string, argumente: string[], { eingabe = "", ordner, timeoutMs }: { eingabe?: string; ordner?: string; timeoutMs: number }): Promise<Ausgang> {
  return new Promise((fertig) => {
    let abgelaufen = false;
    const kind = spawn(programm, argumente, {
      cwd: ordner,
      env: umgebung(),
      shell: false,
      detached: process.platform !== "win32",
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    laufende.add(kind);
    const uhr = setTimeout(() => {
      abgelaufen = true;
      toete(kind);
    }, timeoutMs);
    const ende = (ausgang: Ausgang) => {
      clearTimeout(uhr);
      laufende.delete(kind);
      fertig(ausgang);
    };

    const sammeln = (strom: NodeJS.ReadableStream) => {
      const teile: Buffer[] = [];
      let groesse = 0;
      strom.on("data", (t: Buffer) => {
        groesse += t.length;
        if (groesse > AUSGABE_GRENZE) toete(kind);
        else teile.push(t);
      });
      return () => Buffer.concat(teile).toString("utf8");
    };
    const ausgabe = sammeln(kind.stdout);
    const fehlerausgabe = sammeln(kind.stderr);

    kind.on("error", () => ende({ art: "fehlt" }));
    kind.on("close", (code) => ende(abgelaufen ? { art: "timeout" } : { art: "beendet", code, ausgabe: ausgabe(), fehlerausgabe: fehlerausgabe() }));
    kind.stdin.on("error", () => {
      /* Das Programm hat die Eingabe nicht zu Ende gelesen. Der Ausgang zählt. */
    });
    kind.stdin.end(eingabe);
  });
}

async function version(programm: string): Promise<ProgrammStatus> {
  const a = await starte(programm, ["--version"], { timeoutMs: 10_000 });
  if (a.art !== "beendet" || a.code !== 0) return { verfuegbar: false, version: null };
  return { verfuegbar: true, version: a.ausgabe.trim().split("\n")[0]?.slice(0, 100) || null };
}

export async function programmStatus(k: Pick<Konfiguration, "claude" | "codex">) {
  const [claude, codex] = await Promise.all([version(k.claude), version(k.codex)]);
  return { claude, codex };
}
