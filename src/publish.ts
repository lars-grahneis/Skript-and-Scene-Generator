import { clock, seconds, type Project, type Format } from "./model";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { zipSync, strToU8 } from "fflate";
import { folder, fail } from "./store";
export function limit(): never {
  return fail(
    422,
    "heygen_limit",
    "HeyGen-Grenze erreicht. Länge, Szenenzahl und Avatartexte prüfen.",
  );
}
export function prompt(p: Project, f: Format) {
  const header = `${f === "youtube" ? "YouTube 16:9, " + p.thema.zielminuten + " min" : "LinkedIn 9:16, 60–90 s"}, ${p.thema.sprache === "de" ? "Deutsch" : "Englisch"}. Sprechtext wörtlich übernehmen, nicht verändern.\n`;
  const scenes = p.fassungen[f].szenen;
  const build = (n: number) =>
    header +
    scenes
      .map(
        (s, i) =>
          `${i + 1}. ${s.art} · Sprechtext: ${s.sprechtext}\nRegie: ${s.regie.slice(0, n)}\nBildidee: ${s.bildidee.slice(0, n)}\nEinblendung: ${s.einblendung.slice(0, n)}`,
      )
      .join("\n");
  let n = 10000;
  while (build(n).length > 10000) {
    if (!n) limit();
    n = Math.floor(n / 2);
  }
  return build(n);
}
export function packet(p: Project, f: Format) {
  const { titel, lernziel, sprache } = p.thema;
  const kiHinweis =
    sprache === "de"
      ? "Avatar und Stimme sind KI-erzeugt und bilden eine reale Person nach. Der Inhalt wurde fachlich geprüft."
      : "The avatar and voice are AI-generated and replicate a real person. The content has been reviewed by a subject expert.";
  const quellen = p.quellen
    .map((q) =>
      [q.titel, q.registernummer, q.stand, q.url].filter(Boolean).join(" · "),
    )
    .join("\n\n");
  let time = 0;
  const kapitel: { zeit: string; titel: string }[] = [],
    einblendungen: { zeit: string; text: string }[] = [];
  p.fassungen[f].szenen.forEach((s, i) => {
    const zeit = clock(time);
    if (kapitel.at(-1)?.zeit !== zeit)
      kapitel.push({
        zeit,
        titel: s.einblendung || s.bildidee || "Szene " + (i + 1),
      });
    if (s.einblendung) einblendungen.push({ zeit, text: s.einblendung });
    time += seconds(s, sprache);
  });
  const marks = kapitel.map((k) => k.zeit + " " + k.titel).join("\n");
  const beschreibung = [
    lernziel,
    f === "youtube" ? marks : "",
    quellen,
    kiHinweis,
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    titel,
    beschreibung,
    kapitel,
    linkedinText: [titel, lernziel, kiHinweis, quellen].join("\n\n"),
    kiHinweis,
    einblendungen,
    quellen,
  };
}
export function archive(p: Project, f: Format) {
  const pack = packet(p, f);
  const files: Record<string, Uint8Array> = {
    "titel.txt": strToU8(pack.titel),
    "beschreibung.txt": strToU8(pack.beschreibung),
    "linkedin.txt": strToU8(pack.linkedinText),
    "quellen.md": strToU8(pack.quellen),
    "einblendungen.txt": strToU8(
      pack.einblendungen.map((e) => e.zeit + " " + e.text).join("\n"),
    ),
  };
  const media = p.renders.findLast(
    (r) => r.format === f && r.status === "fertig",
  )?.dateien;
  if (media?.video)
    files["video.mp4"] = readFileSync(join(folder(p.id), media.video));
  if (media?.untertitel)
    files["untertitel.srt"] = readFileSync(
      join(folder(p.id), media.untertitel),
    );
  return Buffer.from(zipSync(files, { level: 0 }));
}
