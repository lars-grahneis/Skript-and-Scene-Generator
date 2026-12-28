import { ZIELBEREICH, gesamtDauer, zeitmarke } from "./dauer.ts";
import { AppFehler } from "./fehler.ts";
import type { Format, Projekt } from "./typen.ts";

export const PROMPT_GRENZE = 10_000;

/** R-50: Prompt für den HeyGen Video Agent. Wird nie gekürzt. */
export function heygenPrompt(p: Projekt, format: Format): string {
  const { szenen } = p.fassungen[format];
  const sekunden = gesamtDauer(szenen, p.thema.sprache);
  const kopf = [
    `Erstelle ein Lehrvideo mit meinem Avatar: „${p.thema.titel}“`,
    `Format: ${format === "youtube" ? "16:9 (Querformat, YouTube)" : "9:16 (Hochformat, LinkedIn)"}`,
    `Zieldauer: etwa ${zeitmarke(sekunden)} Minuten (Rahmen ${ZIELBEREICH[format].text})`,
    `Sprache: ${p.thema.sprache === "de" ? "Deutsch" : "Englisch"}`,
    `Zielgruppe: ${p.thema.zielgruppe}`,
    "",
    "Wichtig: Übernimm jeden Sprechtext wörtlich. Nichts ändern, kürzen, ergänzen oder übersetzen. Regie, Bildidee und Einblendung werden nicht gesprochen. Halte die Reihenfolge der Szenen ein. Erzeuge keine histologischen Bilder.",
  ];
  const teile = szenen.map((s, i) =>
    [
      `Szene ${i + 1} (${s.art === "avatar" ? "Avatar" : "Bild"})`,
      s.sprechtext.trim() ? `Sprechtext: ${s.sprechtext}` : `Ohne Sprechtext, ${s.standdauer} Sekunden`,
      s.regie && `Regie: ${s.regie}`,
      s.bildidee && `Bildidee: ${s.bildidee}`,
      s.einblendung && `Einblendung: ${s.einblendung}`,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  const prompt = [kopf.join("\n"), ...teile].join("\n\n");
  if (prompt.length > PROMPT_GRENZE)
    throw new AppFehler(
      422,
      "heygen_limit",
      `Der Prompt hat ${prompt.length.toLocaleString("de-DE")} Zeichen, HeyGen erlaubt höchstens 10.000. Kürze Sprechtext, Regie oder Bildideen. Gekürzt wird nichts von selbst.`,
    );
  return prompt;
}
