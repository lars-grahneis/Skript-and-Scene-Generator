import type { Format, Sprache, Szene } from "./typen.ts";

/** Startwerte ohne Beleg, siehe R-06. Die Oberfläche weist darauf hin. */
export const SPRECHTEMPO: Record<Sprache, number> = { de: 130, en: 150 };

export const ZIELBEREICH: Record<Format, { min: number; max: number; text: string }> = {
  youtube: { min: 240, max: 480, text: "4–8 Minuten" },
  linkedin: { min: 60, max: 90, text: "60–90 Sekunden" },
};

export const woerter = (t: string): number => t.split(/\s+/).filter(Boolean).length;

export function szenenDauer(szene: Pick<Szene, "art" | "sprechtext" | "standdauer">, sprache: Sprache): number {
  const anzahl = woerter(szene.sprechtext);
  if (anzahl === 0) return szene.art === "bild" ? szene.standdauer : 0;
  return Math.max(2, Math.round((anzahl * 60) / SPRECHTEMPO[sprache]));
}

export const gesamtDauer = (szenen: Szene[], sprache: Sprache): number => szenen.reduce((summe, s) => summe + szenenDauer(s, sprache), 0);

/** Startzeit jeder Szene in Sekunden. */
export function startzeiten(szenen: Szene[], sprache: Sprache): number[] {
  let zeit = 0;
  return szenen.map((s) => {
    const start = zeit;
    zeit += szenenDauer(s, sprache);
    return start;
  });
}

/** 75 → "01:15", ab einer Stunde "1:00:00". */
export function zeitmarke(sekunden: number): string {
  const s = Math.floor(sekunden);
  const zwei = (n: number) => String(n).padStart(2, "0");
  const std = Math.floor(s / 3600);
  const rest = `${zwei(Math.floor((s % 3600) / 60))}:${zwei(s % 60)}`;
  return std ? `${std}:${rest}` : rest;
}
