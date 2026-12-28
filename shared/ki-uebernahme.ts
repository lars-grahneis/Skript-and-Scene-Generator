import { AppFehler, nichtGefunden } from "./fehler.ts";
import type { KiAntwort, KiSzene } from "./ki-schema.ts";
import { istWebadresse } from "./schema.ts";
import type { Aufgabe, Format, Projekt, Szene } from "./typen.ts";

export type KiAuftrag = { aufgabe: Aufgabe; format: Format; szeneId: string | null };

const inhalt = (s: KiSzene) => ({
  art: s.art,
  sprechtext: s.sprechtext,
  regie: s.regie,
  bildidee: s.bildidee,
  einblendung: s.einblendung,
  standdauer: Math.min(300, Math.max(1, Math.round(s.standdauer) || 1)),
});
const alsSzene = (s: KiSzene, id: string): Szene => ({ id, ...inhalt(s), bild: null });

const adresse = (url: string) => {
  const t = url.trim();
  return istWebadresse(t) ? t : "";
};
const vergleichbar = (url: string) => new URL(url).href.replace(/\/$/, "");

/** Vor dem Aufruf prüfen, damit ein unmöglicher Auftrag keine Zeit und kein Kontingent kostet. */
export function pruefeAuftrag(p: Projekt, { aufgabe, format, szeneId }: KiAuftrag): void {
  if (aufgabe === "szene" && !p.fassungen[format].szenen.some((s) => s.id === szeneId)) throw nichtGefunden("Die Szene");
  if (aufgabe === "kurzfassung" && p.fassungen.youtube.szenen.length === 0)
    throw new AppFehler(400, "ungueltig", "Die Kurzfassung entsteht aus der YouTube-Fassung. Lege dort zuerst Szenen an.");
}

/** R-34 und R-35: baut die geprüfte Antwort ein. IDs kommen von `neueId`, nichts gilt als geprüft. */
export function uebernehmeKi(p: Projekt, auftrag: KiAuftrag, antwort: KiAntwort[Aufgabe], neueId: () => string): Projekt {
  pruefeAuftrag(p, auftrag);
  switch (auftrag.aufgabe) {
    case "quellen": {
      const bekannt = new Set(p.quellen.filter((q) => istWebadresse(q.url)).map((q) => vergleichbar(q.url)));
      const neu = (antwort as KiAntwort["quellen"]).quellen.flatMap((q) => {
        const url = adresse(q.url);
        if (url) {
          if (bekannt.has(vergleichbar(url))) return [];
          bekannt.add(vergleichbar(url));
        }
        return [{ id: neueId(), titel: q.titel, art: q.art, registernummer: q.registernummer, stand: q.stand, url, geprueft: false }];
      });
      return { ...p, quellen: [...p.quellen, ...neu] };
    }
    case "skript": {
      const { abschnitte, aussagen } = antwort as KiAntwort["skript"];
      const quellen = new Set(p.quellen.map((q) => q.id));
      return {
        ...p,
        skript: { abschnitte: abschnitte.map((a) => ({ id: neueId(), typ: a.typ, text: a.text })) },
        aussagen: aussagen.map((a) => ({ id: neueId(), text: a.text, quellenIds: [...new Set(a.quellenIds)].filter((q) => quellen.has(q)), geprueft: false })),
      };
    }
    case "szenen":
    case "kurzfassung": {
      const ziel: Format = auftrag.aufgabe === "szenen" ? "youtube" : "linkedin";
      const { szenen } = antwort as KiAntwort["szenen"];
      return { ...p, fassungen: { ...p.fassungen, [ziel]: { szenen: szenen.map((s) => alsSzene(s, neueId())) } } };
    }
    case "szene": {
      const { szene } = antwort as KiAntwort["szene"];
      const szenen = p.fassungen[auftrag.format].szenen.map((s) => (s.id === auftrag.szeneId ? { ...s, ...inhalt(szene) } : s));
      return { ...p, fassungen: { ...p.fassungen, [auftrag.format]: { szenen } } };
    }
  }
}
