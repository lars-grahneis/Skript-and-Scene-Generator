// Nachbildung von `claude` und `codex`. Wird über erzeugte Startskripte aufgerufen (siehe helfer.mjs).
// Argumente: <claude|codex> <Zustandsordner> <ursprüngliche Argumente …>
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [, , art, zustand, ...args] = process.argv;
if (args.includes("--version")) {
  console.log(art === "claude" ? "2.1.358 (Claude Code)" : "codex-cli 0.180.0");
  process.exit(0);
}

const modusDatei = join(zustand, "modus.json");
const modus = existsSync(modusDatei) ? JSON.parse(readFileSync(modusDatei, "utf8")) : {};
const wert = (...namen) => {
  for (const [i, a] of args.entries()) {
    for (const n of namen) {
      if (a === n) return args[i + 1];
      if (n.startsWith("--") && a.startsWith(`${n}=`)) return a.slice(n.length + 1);
    }
  }
};

let eingabe = "";
if (!process.stdin.isTTY) for await (const teil of process.stdin) eingabe += teil;

const schemaText = art === "claude" ? wert("--json-schema") : readFileSync(wert("--output-schema"), "utf8");
const schema = JSON.parse(schemaText);
const felder = Object.keys(schema.properties ?? {});

appendFileSync(
  join(zustand, "aufrufe.jsonl"),
  `${JSON.stringify({
    art,
    args,
    eingabe,
    schema,
    pid: process.pid,
    ordner: process.cwd(),
    ordnerInhalt: readdirSync(process.cwd()),
    umgebung: Object.keys(process.env),
  })}\n`,
);

if (modus.haengen) await new Promise((r) => setTimeout(r, 60_000));
if (modus.absturz) {
  console.error("Nachgebildeter Absturz");
  process.exit(1);
}

const szene = (n, art = "avatar") => ({
  art,
  sprechtext: `Szene ${n} erklärt einen Gedanken in einem kurzen Satz.`,
  regie: "Ruhig sprechen.",
  bildidee: "Schema",
  einblendung: `Punkt ${n}`,
  standdauer: 5,
});
const standard = {
  quellen: { quellen: [{ titel: "Testleitlinie", art: "leitlinie", registernummer: "000-000", stand: "2025-01", url: "https://example.org/leitlinie" }] },
  abschnitte: {
    abschnitte: [
      { typ: "lernziel", text: "Nach dem Video kannst du X." },
      { typ: "einstieg", text: "Einstieg." },
      { typ: "kernkonzept", text: "Kern." },
      { typ: "klinikbezug", text: "Klinik." },
      { typ: "fehler", text: "Fehler." },
      { typ: "abruffrage", text: "Frage?" },
      { typ: "fazit", text: "Fazit." },
    ],
    aussagen: [{ text: "Prüfbare Aussage.", quellenIds: [] }],
  },
  szenen: { szenen: [szene(1), szene(2), szene(3)] },
  szene: { szene: szene(99) },
};
const schluessel = ["quellen", "abschnitte", "szenen", "szene"].find((k) => felder.includes(k));
const antwort = modus.antwort ?? standard[schluessel] ?? {};

if (art === "claude") {
  if (modus.istFehler) console.log(JSON.stringify({ type: "result", subtype: "error_during_execution", is_error: true, result: "Nutzungslimit erreicht" }));
  else console.log(JSON.stringify({ type: "result", subtype: "success", is_error: false, result: JSON.stringify(antwort), structured_output: antwort }));
} else {
  console.log("Nachgebildete Ausgabe von codex");
  writeFileSync(wert("-o", "--output-last-message"), JSON.stringify(antwort));
}
