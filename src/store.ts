import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { project, format, blocked, invalidate, type Project } from "./model";
if (existsSync(".env")) process.loadEnvFile();
export const env = process.env;
export const data = resolve(env.AVATORIUM_DATA_DIR || "data");
export const secret = env.HEYGEN_API_KEY || "";
export const redact = (s: string) =>
  secret ? s.replaceAll(secret, "[entfernt]") : s;
export class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(redact(message));
  }
}
export function fail(
  status = 400,
  code = "ungueltig",
  msg = "Eingaben prüfen und erneut versuchen.",
): never {
  throw new Problem(status, code, msg);
}
export function missing(): never {
  return fail(
    404,
    "nicht_gefunden",
    "Eintrag nicht gefunden. Projektliste prüfen.",
  );
}
export function folder(id: string) {
  if (!/^[a-z0-9-]+$/.test(id)) missing();
  return join(data, id);
}
export function atomic(file: string, content: string | Buffer) {
  const tmp = file + "." + crypto.randomUUID() + ".tmp";
  writeFileSync(tmp, content, { mode: 0o600, flush: true });
  renameSync(tmp, file);
}
export function read(id: string) {
  const file = join(folder(id), "projekt.json");
  if (!existsSync(file)) missing();
  try {
    const p = project.parse(JSON.parse(readFileSync(file, "utf8")));
    if (p.id === id) return p;
  } catch (error) {
    if (!(error instanceof Error)) throw error;
  }
  return fail(
    500,
    "defekt",
    "Projektdatei beschädigt. Bitte Sicherung prüfen.",
  );
}
export function list() {
  return readdirSync(data)
    .flatMap((id) => {
      try {
        const p = read(id);
        return [{ id, titel: p.thema.titel, aktualisiertAm: p.aktualisiertAm }];
      } catch (error) {
        if (error instanceof Problem) return [];
        throw error;
      }
    })
    .sort((a, b) => b.aktualisiertAm.localeCompare(a.aktualisiertAm));
}
export function persist(p: Project) {
  const dir = folder(p.id);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const clean = project.parse(p);
  atomic(join(dir, "projekt.json"), JSON.stringify(clean));
  return clean;
}
export function current(p: Project) {
  const old = read(p.id);
  if (old.revision !== p.revision)
    fail(
      409,
      "veraltet",
      "Neuere Version vorhanden. Eingaben sichern und Projekt neu laden.",
    );
  return old;
}
export function save(p: Project) {
  const old = current(p);
  invalidate(old, p);
  for (const f of format.options)
    for (const { bild } of p.fassungen[f].szenen) {
      if (!bild) continue;
      const file = join(folder(p.id), bild.datei);
      if (!existsSync(file)) fail();
      if (blocked(bild)) atomic(file + ".blocked", "1");
      if (existsSync(file + ".blocked")) {
        bild.herkunft = "histologie";
        bild.kiErzeugt = true;
      }
    }
  p.aktualisiertAm = new Date().toISOString();
  p.revision++;
  return persist(p);
}
