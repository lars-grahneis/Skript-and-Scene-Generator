import { gesamtDauer, startzeiten, zeitmarke } from "./dauer.ts";
import type { Format, Paket, Projekt, Sprache } from "./typen.ts";

/** Grundlage: Art. 50 Abs. 4 der Verordnung (EU) 2024/1689. */
const KI_HINWEIS: Record<Sprache, string> = {
  de: "KI-Hinweis: Avatar und Stimme in diesem Video sind mit KI erzeugt und bilden eine reale Person nach. Der Inhalt wurde vor der Veröffentlichung fachlich geprüft.",
  en: "AI disclosure: The avatar and voice in this video are AI-generated and recreate a real person. The content was professionally reviewed before publication.",
};

const WORTE = {
  de: { lernziel: "Lernziel", kapitel: "Kapitel", quellen: "Quellen", register: "Registernummer/DOI", stand: "Stand", start: "Einstieg" },
  en: { lernziel: "Learning objective", kapitel: "Chapters", quellen: "Sources", register: "Registry no./DOI", stand: "As of", start: "Introduction" },
};

const einzeilig = (t: string) => t.replace(/\s+/g, " ").trim();
const anfang = (t: string) => {
  const w = einzeilig(t).split(" ");
  return w.length > 7 ? `${w.slice(0, 7).join(" ")} …` : w.join(" ");
};

/** Sehr kurze Szenen bekommen keine eigene Marke. Zwischen zwei Marken liegen mindestens 10 Sekunden. */
const MINDESTABSTAND = 10;

function kapitel(p: Projekt, format: Format): Paket["kapitel"] {
  const { szenen } = p.fassungen[format];
  const zeiten = startzeiten(szenen, p.thema.sprache);
  const ende = gesamtDauer(szenen, p.thema.sprache);
  const marken: { sekunde: number; titel: string }[] = [];
  szenen.forEach((s, i) => {
    const sekunde = zeiten[i] ?? 0;
    const letzte = marken.at(-1);
    if (letzte && (sekunde - letzte.sekunde < MINDESTABSTAND || ende - sekunde < MINDESTABSTAND)) return;
    marken.push({ sekunde, titel: einzeilig(s.einblendung) || anfang(s.sprechtext) || einzeilig(s.bildidee) || WORTE[p.thema.sprache].start });
  });
  return marken.map((m) => ({ zeit: zeitmarke(m.sekunde), titel: m.titel }));
}

/** R-60: Texte für die Veröffentlichung in der Sprache des Videos. */
export function bauePaket(p: Projekt, format: Format): Paket {
  const w = WORTE[p.thema.sprache];
  const { szenen } = p.fassungen[format];
  const zeiten = startzeiten(szenen, p.thema.sprache);
  const marken = kapitel(p, format);
  const kiHinweis = KI_HINWEIS[p.thema.sprache];
  const lernziel = p.thema.lernziel.trim();

  const quellenzeilen = p.quellen.map((q) => {
    const angaben = [q.titel, q.registernummer && `${w.register}: ${q.registernummer}`, q.stand && `${w.stand}: ${q.stand}`, q.url].filter(Boolean);
    return `- ${angaben.join(" | ")}`;
  });
  const abschnitte = [
    lernziel && `${w.lernziel}: ${lernziel}`,
    format === "youtube" && `${w.kapitel}\n${marken.map((k) => `${k.zeit} ${k.titel}`).join("\n")}`,
    quellenzeilen.length > 0 && `${w.quellen}\n${quellenzeilen.join("\n")}`,
    kiHinweis,
  ];

  const einstieg = szenen.find((s) => s.sprechtext.trim())?.sprechtext.trim() ?? "";
  return {
    titel: p.thema.titel,
    beschreibung: abschnitte.filter(Boolean).join("\n\n"),
    kapitel: marken,
    linkedinText: [p.thema.titel, einstieg, lernziel, quellenzeilen.length > 0 && `${w.quellen}\n${quellenzeilen.join("\n")}`, kiHinweis].filter(Boolean).join("\n\n"),
    kiHinweis,
    einblendungen: szenen.flatMap((s, i) => (s.einblendung.trim() ? [{ zeit: zeitmarke(zeiten[i] ?? 0), text: s.einblendung }] : [])),
    quellen: p.quellen.map(({ titel, art, registernummer, stand, url }) => ({ titel, art, registernummer, stand, url })),
  };
}

/** Textdateien für den Download nach R-61. */
export function paketDateien(paket: Paket, sprache: Sprache): { name: string; inhalt: string }[] {
  const w = WORTE[sprache];
  const md = (t: string) => t.replace(/([\\[\]*_`<>#])/g, "\\$1");
  const quellen = paket.quellen
    .map((q) => `- **${md(q.titel)}**${q.registernummer ? `  \n  ${w.register}: ${md(q.registernummer)}` : ""}${q.stand ? `  \n  ${w.stand}: ${md(q.stand)}` : ""}${q.url ? `  \n  <${q.url}>` : ""}`)
    .join("\n");
  return [
    { name: "titel.txt", inhalt: `${paket.titel}\n` },
    { name: "beschreibung.txt", inhalt: `${paket.beschreibung}\n` },
    { name: "linkedin.txt", inhalt: `${paket.linkedinText}\n` },
    { name: "quellen.md", inhalt: `# ${w.quellen}\n\n${quellen}\n` },
    { name: "einblendungen.txt", inhalt: paket.einblendungen.map((e) => `${e.zeit}  ${einzeilig(e.text)}\n`).join("") },
  ];
}
