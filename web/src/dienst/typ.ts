import type { Aufgabe, Avatar, Format, Motor, Paket, Projekt, ProjektKurz, Render, Sprache, Status, Stimme, Vorschau, Weg } from "../../../shared/typen.ts";

export type KiZiel = { aufgabe: Aufgabe; format: Format; szeneId: string | null };

/** Alles, was die Oberfläche vom Server braucht. Die Demo erfüllt dieselbe Schnittstelle im Browser. */
export interface Dienst {
  readonly demo: boolean;
  /** Projekt, das ohne Adresse zuerst geöffnet wird. */
  readonly startId: string | null;
  status(): Promise<Status>;
  liste(): Promise<ProjektKurz[]>;
  anlegen(titel: string): Promise<Projekt>;
  laden(id: string): Promise<Projekt>;
  speichern(p: Projekt): Promise<Projekt>;
  loeschen(id: string): Promise<void>;
  ki(id: string, motor: Motor, ziel: KiZiel): Promise<Projekt>;
  kiPrompt(id: string, ziel: KiZiel): Promise<string>;
  kiEinfuegen(id: string, ziel: KiZiel, antwort: string): Promise<Projekt>;
  bild(id: string, format: Format, szeneId: string, datei: File): Promise<Projekt>;
  medienUrl(id: string, datei: string): string;
  heygenPrompt(id: string, format: Format): Promise<string>;
  avatare(): Promise<Avatar[]>;
  stimmen(sprache: Sprache): Promise<Stimme[]>;
  vorschau(id: string, format: Format, weg: Weg): Promise<Vorschau>;
  render(id: string, format: Format, weg: Weg, bestaetigung: string): Promise<Render>;
  aktualisieren(id: string, renderId: string): Promise<Render>;
  wiederholen(id: string, renderId: string): Promise<Render>;
  paket(id: string, format: Format): Promise<Paket>;
  paketLaden(id: string, format: Format): Promise<void>;
}

export function ladeHerunter(url: string, name: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
}
