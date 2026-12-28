import { createContext, useContext } from "react";
import type { Format, Motor, Projekt, Status } from "../../shared/typen.ts";
import type { KiZiel } from "./dienst/typ.ts";
import type { ProjektSpeicher } from "./projektspeicher.ts";
import type { Bereich } from "./route.ts";

export type KiLauf = { ziel: KiZiel; motor: Motor; seit: number };
export type MotorWahl = Motor | "zwischenablage";

export type ProjektKontext = {
  projekt: Projekt;
  speicher: ProjektSpeicher;
  aendere: (fn: (p: Projekt) => Projekt) => void;
  format: Format;
  setzeFormat: (f: Format) => void;
  /** Öffnet einen Bereich und setzt den Fokus auf ein Element darin. */
  springe: (bereich: Bereich, elementId?: string) => void;
  melde: (fehler: unknown) => void;
  /** Kurzer Hinweis, auf Wunsch mit Rückgängig. */
  sage: (text: string, zurueck?: () => void) => void;
  status: Status | null;
  motor: MotorWahl;
  setzeMotor: (m: MotorWahl) => void;
  ki: KiLauf | null;
  starteKi: (motor: Motor, ziel: KiZiel) => Promise<void>;
};

export const Kontext = createContext<ProjektKontext | null>(null);

export function useProjekt(): ProjektKontext {
  const k = useContext(Kontext);
  if (!k) throw new Error("Kein Projekt geöffnet");
  return k;
}
