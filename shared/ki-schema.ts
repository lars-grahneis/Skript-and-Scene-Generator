import { AppFehler } from "./fehler.ts";
import { FormFehler, auswahl, liste, objekt, text, zahl, type Pruefer } from "./pruefer.ts";
import { ABSCHNITTTYPEN, QUELLENARTEN, SZENENARTEN, type Abschnitt, type Aufgabe, type Quelle, type Szene } from "./typen.ts";

export type KiQuelle = Pick<Quelle, "titel" | "art" | "registernummer" | "stand" | "url">;
export type KiSzene = Pick<Szene, "art" | "sprechtext" | "regie" | "bildidee" | "einblendung" | "standdauer">;
export type KiAntwort = {
  quellen: { quellen: KiQuelle[] };
  skript: { abschnitte: Pick<Abschnitt, "typ" | "text">[]; aussagen: { text: string; quellenIds: string[] }[] };
  szenen: { szenen: KiSzene[] };
  kurzfassung: { szenen: KiSzene[] };
  szene: { szene: KiSzene };
};

type Schema = Record<string, unknown>;
const s = (description: string): Schema => ({ type: "string", description });
const wahl = (werte: readonly string[]): Schema => ({ type: "string", enum: [...werte] });
const feld = (items: Schema): Schema => ({ type: "array", items });
/** Codex verlangt in jedem Objekt alle Felder in `required` und keine weiteren. */
const obj = (properties: Record<string, Schema>): Schema => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

const szeneSchema = obj({
  art: wahl(SZENENARTEN),
  sprechtext: s("Gesprochener Text, wörtlich"),
  regie: s("Hinweis zu Haltung, Ton und Blick"),
  bildidee: s("Was im Bild zu sehen ist"),
  einblendung: s("Kurzer Text im Bild oder leer"),
  standdauer: { type: "number", description: "Sekunden, 1 bis 300; zählt nur bei Bildszenen ohne Sprechtext" },
});
const szenenSchema = obj({ szenen: feld(szeneSchema) });

export const KI_SCHEMA: Record<Aufgabe, Schema> = {
  quellen: obj({
    quellen: feld(
      obj({
        titel: s("Vollständiger Titel"),
        art: wahl(QUELLENARTEN),
        registernummer: s("AWMF-Registernummer oder DOI, sonst leer"),
        stand: s("Stand, z. B. 2025-06, sonst leer"),
        url: s("Adresse mit https://, sonst leer"),
      }),
    ),
  }),
  skript: obj({
    abschnitte: feld(obj({ typ: wahl(ABSCHNITTTYPEN), text: s("Text des Abschnitts") })),
    aussagen: feld(obj({ text: s("Eine einzelne prüfbare Fachaussage"), quellenIds: feld(s("ID einer vorhandenen Quelle")) })),
  }),
  szenen: szenenSchema,
  kurzfassung: szenenSchema,
  szene: obj({ szene: szeneSchema }),
};

const lang = text({ max: 100_000 });
const kurz = text({ max: 2_000 });
const kiSzene: Pruefer<KiSzene> = objekt<KiSzene>({
  art: auswahl(SZENENARTEN),
  sprechtext: lang,
  regie: lang,
  bildidee: lang,
  einblendung: kurz,
  standdauer: zahl(),
});
const kiSzenen = objekt({ szenen: liste(kiSzene, { min: 1, max: 200 }) });

const PRUEFER: { [A in Aufgabe]: Pruefer<KiAntwort[A]> } = {
  quellen: objekt({
    quellen: liste(
      objekt<KiQuelle>({ titel: text({ max: 2_000, pflicht: true }), art: auswahl(QUELLENARTEN), registernummer: kurz, stand: kurz, url: text({ max: 2_000 }) }),
      { max: 200 },
    ),
  }),
  skript: objekt({
    abschnitte: liste(objekt({ typ: auswahl(ABSCHNITTTYPEN), text: lang }), { min: 1, max: 200 }),
    aussagen: liste(objekt({ text: text({ max: 100_000, pflicht: true }), quellenIds: liste(kurz) }), { max: 500 }),
  }),
  szenen: kiSzenen,
  kurzfassung: kiSzenen,
  szene: objekt({ szene: kiSzene }),
};

const unbrauchbar = (grund: string) => new AppFehler(422, "ki_antwort_ungueltig", `Die Antwort der KI ist nicht verwendbar (${grund}). Das Projekt wurde nicht verändert.`);

export function pruefeKiAntwort<A extends Aufgabe>(aufgabe: A, wert: unknown): KiAntwort[A] {
  try {
    return PRUEFER[aufgabe](wert, "");
  } catch (e) {
    if (e instanceof FormFehler) throw unbrauchbar(e.message);
    throw e;
  }
}

/** Ende eines JSON-Objekts, das bei `start` beginnt, oder -1. Klammern in Zeichenketten zählen nicht. */
function objektEnde(t: string, start: number): number {
  let tiefe = 0;
  let inText = false;
  for (let i = start; i < t.length; i++) {
    const z = t[i];
    if (inText) {
      if (z === "\\") i++;
      else if (z === '"') inText = false;
    } else if (z === '"') inText = true;
    else if (z === "{") tiefe++;
    else if (z === "}" && --tiefe === 0) return i;
  }
  return -1;
}

function* kandidaten(antwort: string): Generator<unknown> {
  const versuche = function* (t: string) {
    try {
      yield JSON.parse(t) as unknown;
    } catch {
      /* kein JSON */
    }
  };
  yield* versuche(antwort.trim());
  for (const block of antwort.matchAll(/```[^\n`]*\r?\n([\s\S]*?)```/g)) yield* versuche(block[1] ?? "");
  let start = antwort.indexOf("{");
  for (let n = 0; start >= 0 && n < 200; n++) {
    const ende = objektEnde(antwort, start);
    let weiter = start + 1;
    if (ende > 0) {
      for (const wert of versuche(antwort.slice(start, ende + 1))) {
        weiter = ende + 1;
        yield wert;
      }
    }
    start = antwort.indexOf("{", weiter);
  }
}

/** R-19: Versteht reines JSON, einen Markdown-Codeblock und JSON mit Text davor und danach. */
export function leseEingefuegt<A extends Aufgabe>(aufgabe: A, antwort: string): KiAntwort[A] {
  let letzter: unknown = unbrauchbar("kein JSON gefunden");
  for (const wert of kandidaten(antwort)) {
    try {
      return pruefeKiAntwort(aufgabe, wert);
    } catch (e) {
      letzter = e;
    }
  }
  throw letzter;
}
