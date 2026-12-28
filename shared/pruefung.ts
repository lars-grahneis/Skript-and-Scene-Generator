import type { Format, OffenerPunkt, Projekt, Pruefergebnis } from "./typen.ts";

const auszug = (t: string) => (t.length > 80 ? `${t.slice(0, 77).trimEnd()}…` : t);

/** Fachliche Prüfung nach R-41. Gilt in Server, Oberfläche und Demo gleich. */
export function pruefe(p: Projekt, format: Format): Pruefergebnis {
  const offen: OffenerPunkt[] = [];
  const { szenen } = p.fassungen[format];
  const quellen = new Set(p.quellen.map((q) => q.id));

  if (szenen.length === 0) offen.push({ code: "keine_szenen", text: "Diese Fassung hat noch keine Szene.", bezug: null });

  for (const a of p.aussagen) {
    if (!a.quellenIds.some((q) => quellen.has(q))) offen.push({ code: "aussage_ohne_beleg", text: `Ohne Beleg: ${auszug(a.text)}`, bezug: a.id });
    if (!a.geprueft) offen.push({ code: "aussage_ungeprueft", text: `Noch nicht geprüft: ${auszug(a.text)}`, bezug: a.id });
  }

  if (!p.pruefung.keinPatientenbezug) offen.push({ code: "patientenbezug_offen", text: "Bestätige, dass nichts auf einzelne Patienten schließen lässt.", bezug: null });
  if (!p.pruefung.wortlautGelesen) offen.push({ code: "wortlaut_offen", text: "Bestätige, dass du den Wortlaut beider Fassungen gelesen hast.", bezug: null });

  szenen.forEach((s, i) => {
    const nr = `Szene ${i + 1}`;
    if (!s.bild) {
      if (s.art === "bild") offen.push({ code: "bild_fehlt", text: `${nr}: Das Bild fehlt.`, bezug: s.id });
      return;
    }
    const { herkunft, kiErzeugt, quelle, anonymisiert, rechteGeklaert } = s.bild;
    if (herkunft === "histologie" && kiErzeugt) offen.push({ code: "ki_histologie", text: `${nr}: KI-erzeugte Histologie ist nicht zulässig. Entferne oder ersetze das Bild.`, bezug: s.id });
    if (herkunft === "histologie" && (!quelle.trim() || !anonymisiert)) offen.push({ code: "histologie_nachweis", text: `${nr}: Beim histologischen Bild fehlen Quelle oder Anonymisierung.`, bezug: s.id });
    if (!rechteGeklaert) offen.push({ code: "bildrechte_offen", text: `${nr}: Die Bildrechte sind nicht geklärt.`, bezug: s.id });
  });

  return { freigegeben: offen.length === 0, offen };
}
