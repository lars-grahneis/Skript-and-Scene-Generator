/**
 * Kleine Bausteine zum Prüfen fremder Daten. Jeder Prüfer liefert einen neu aufgebauten Wert,
 * unbekannte Felder fallen dabei weg.
 */
export class FormFehler extends Error {}

export type Pruefer<T> = (wert: unknown, pfad: string) => T;

const zeige = (pfad: string) => pfad || "Eingabe";
const abbruch = (pfad: string, text: string): never => {
  throw new FormFehler(`${zeige(pfad)}: ${text}`);
};

export const text = ({ max = 20_000, pflicht = false, muster, hinweis }: { max?: number; pflicht?: boolean; muster?: RegExp; hinweis?: string } = {}): Pruefer<string> =>
  (wert, pfad) => {
    if (typeof wert !== "string") return abbruch(pfad, "Text erwartet.");
    if (pflicht && !wert.trim()) return abbruch(pfad, "darf nicht leer sein.");
    if (wert.length > max) return abbruch(pfad, `höchstens ${max} Zeichen erlaubt.`);
    if (muster && !muster.test(wert)) return abbruch(pfad, hinweis ?? "hat ein ungültiges Format.");
    return wert;
  };

export const zahl = ({ min = -Infinity, max = Infinity, ganz = false }: { min?: number; max?: number; ganz?: boolean } = {}): Pruefer<number> =>
  (wert, pfad) => {
    if (typeof wert !== "number" || !Number.isFinite(wert)) return abbruch(pfad, "Zahl erwartet.");
    if (ganz && !Number.isInteger(wert)) return abbruch(pfad, "ganze Zahl erwartet.");
    if (wert < min || wert > max) return abbruch(pfad, max === Infinity ? `muss mindestens ${min} sein.` : `muss zwischen ${min} und ${max} liegen.`);
    return wert;
  };

export const janein: Pruefer<boolean> = (wert, pfad) => (typeof wert === "boolean" ? wert : abbruch(pfad, "ja oder nein erwartet."));

export const auswahl = <const T extends readonly (string | number)[]>(werte: T): Pruefer<T[number]> =>
  (wert, pfad) => (werte.includes(wert as T[number]) ? (wert as T[number]) : abbruch(pfad, `erlaubt sind ${werte.join(", ")}.`));

export const oderNull = <T>(innen: Pruefer<T>): Pruefer<T | null> => (wert, pfad) => (wert === null ? null : innen(wert, pfad));

export const liste = <T>(innen: Pruefer<T>, { min = 0, max = 1000 }: { min?: number; max?: number } = {}): Pruefer<T[]> =>
  (wert, pfad) => {
    if (!Array.isArray(wert)) return abbruch(pfad, "Liste erwartet.");
    if (wert.length < min) return abbruch(pfad, "darf nicht leer sein.");
    if (wert.length > max) return abbruch(pfad, `höchstens ${max} Einträge erlaubt.`);
    return wert.map((w, i) => innen(w, `${pfad} ${i + 1}`));
  };

export const eindeutig = <T extends { id: string }>(innen: Pruefer<T[]>): Pruefer<T[]> =>
  (wert, pfad) => {
    const ergebnis = innen(wert, pfad);
    if (new Set(ergebnis.map((e) => e.id)).size !== ergebnis.length) return abbruch(pfad, "enthält eine Kennung doppelt.");
    return ergebnis;
  };

export const objekt = <T extends Record<string, unknown>>(felder: { [K in keyof T]: Pruefer<T[K]> }): Pruefer<T> =>
  (wert, pfad) => {
    if (typeof wert !== "object" || wert === null || Array.isArray(wert)) return abbruch(pfad, "Objekt erwartet.");
    const ergebnis = {} as T;
    for (const name of Object.keys(felder) as (keyof T & string)[]) {
      const eigen = Object.hasOwn(wert, name) ? (wert as Record<string, unknown>)[name] : undefined;
      ergebnis[name] = felder[name](eigen, pfad ? `${pfad} › ${name}` : name);
    }
    return ergebnis;
  };
