import { useSyncExternalStore } from "react";

export const BEREICHE = ["thema", "quellen", "skript", "szenen", "pruefung", "video", "lernlog"] as const;
export type Bereich = (typeof BEREICHE)[number];
export const BEREICHSNAME: Record<Bereich, string> = {
  thema: "Thema", quellen: "Quellen", skript: "Skript", szenen: "Szenen", pruefung: "Prüfung", video: "Video", lernlog: "Lernlog",
};

export type Route = { id: string; bereich: Bereich } | null;

export function leseRoute(hash: string): Route {
  const m = /^#\/projekt\/([a-z0-9-]+)(?:\/([a-z]+))?\/?$/.exec(hash);
  if (!m?.[1]) return null;
  return { id: m[1], bereich: BEREICHE.find((b) => b === m[2]) ?? "thema" };
}

export const adresse = (id: string, bereich: Bereich) => `#/projekt/${id}/${bereich}`;

const abonniere = (fn: () => void) => {
  addEventListener("hashchange", fn);
  return () => removeEventListener("hashchange", fn);
};

export const useRoute = (): Route => leseRoute(useSyncExternalStore(abonniere, () => location.hash));
