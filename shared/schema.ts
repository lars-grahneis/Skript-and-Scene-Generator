import { ungueltig } from "./fehler.ts";
import { FormFehler, auswahl, eindeutig, janein, liste, objekt, oderNull, text, zahl, type Pruefer } from "./pruefer.ts";
import {
  ABSCHNITTTYPEN, BILDHERKUNFT, FORMATE, QUELLENARTEN, RENDERSTATUS, SPRACHEN, SZENENARTEN, WEGE,
  type Abschnitt, type Aussage, type Bild, type LernlogEintrag, type Projekt, type Quelle, type Render, type Szene, type Thema,
} from "./typen.ts";

const kurz = text({ max: 2_000 });
const lang = text({ max: 100_000 });
const id = text({ max: 100, muster: /^[A-Za-z0-9_-]+$/, hinweis: "darf nur Buchstaben, Ziffern, - und _ enthalten." });
const zeitpunkt: Pruefer<string> = (wert, pfad) => {
  const t = text({ max: 40, pflicht: true })(wert, pfad);
  if (!/^\d{4}-\d{2}-\d{2}/.test(t) || Number.isNaN(Date.parse(t))) throw new FormFehler(`${pfad}: Datum nach ISO 8601 erwartet.`);
  return t;
};

/** Dateinamen vergibt der Server. Hier geht es darum, dass keiner den Ordner verlassen kann. */
export const DATEINAME = /^[a-z0-9][a-z0-9_-]*\.(png|jpg|jpeg|mp4|srt)$/i;
export const BILDNAME = /^[a-z0-9][a-z0-9_-]*\.(png|jpg|jpeg)$/i;

export const istWebadresse = (wert: string): boolean => {
  if (!/^https?:\/\//i.test(wert)) return false;
  try {
    return ["http:", "https:"].includes(new URL(wert).protocol);
  } catch {
    return false;
  }
};

const webadresse: Pruefer<string> = (wert, pfad) => {
  const t = kurz(wert, pfad);
  if (t !== "" && !istWebadresse(t)) throw new FormFehler(`${pfad}: Die Adresse muss mit http:// oder https:// beginnen.`);
  return t;
};

export const thema = objekt<Thema>({
  titel: text({ max: 200, pflicht: true }),
  zielgruppe: kurz,
  lernziel: kurz,
  sprache: auswahl(SPRACHEN),
  notizen: lang,
  zielminuten: zahl({ min: 4, max: 8 }),
});

const quelle = objekt<Quelle>({
  id,
  titel: kurz,
  art: auswahl(QUELLENARTEN),
  registernummer: kurz,
  stand: kurz,
  url: webadresse,
  geprueft: janein,
});

const abschnitt = objekt<Abschnitt>({ id, typ: auswahl(ABSCHNITTTYPEN), text: lang });
const aussage = objekt<Aussage>({ id, text: lang, quellenIds: liste(id), geprueft: janein });

const bild = objekt<Bild>({
  datei: text({ max: 120, muster: BILDNAME, hinweis: "ist kein gültiger Bildname." }),
  herkunft: auswahl(BILDHERKUNFT),
  kiErzeugt: janein,
  quelle: kurz,
  anonymisiert: janein,
  rechteGeklaert: janein,
});

const szene = objekt<Szene>({
  id,
  art: auswahl(SZENENARTEN),
  sprechtext: lang,
  regie: lang,
  bildidee: lang,
  einblendung: kurz,
  standdauer: zahl({ min: 1, max: 300 }),
  bild: oderNull(bild),
});

const mediendatei = oderNull(text({ max: 120, muster: DATEINAME }));
const render = objekt<Render>({
  id,
  format: auswahl(FORMATE),
  weg: auswahl(WEGE),
  status: auswahl(RENDERSTATUS),
  idempotencyKey: kurz,
  sessionId: oderNull(kurz),
  videoId: oderNull(kurz),
  gestartetAm: zeitpunkt,
  dauerGeschaetzt: zahl({ min: 0 }),
  dauerEcht: oderNull(zahl({ min: 0 })),
  kostenGeschaetztUsd: oderNull(zahl({ min: 0 })),
  fehler: oderNull(lang),
  dateien: objekt({ video: mediendatei, untertitel: mediendatei }),
});

const lernlogEintrag = objekt<LernlogEintrag>({
  id,
  datum: zeitpunkt,
  format: auswahl(FORMATE),
  kostenUsd: oderNull(zahl({ min: 0 })),
  dauerGeschaetzt: oderNull(zahl({ min: 0 })),
  dauerEcht: oderNull(zahl({ min: 0 })),
  zuschauerbindungProzent: oderNull(zahl({ min: 0, max: 100 })),
  erkenntnis: text({ max: 5_000, pflicht: true }),
});

const fassung = objekt({ szenen: eindeutig(liste(szene)) });

const projekt = objekt<Projekt>({
  schemaVersion: auswahl([1]),
  id: text({ max: 64, muster: /^[a-z0-9-]+$/ }),
  revision: zahl({ min: 1, ganz: true }),
  erstelltAm: zeitpunkt,
  aktualisiertAm: zeitpunkt,
  thema,
  quellen: eindeutig(liste(quelle)),
  skript: objekt({ abschnitte: eindeutig(liste(abschnitt)) }),
  aussagen: eindeutig(liste(aussage)),
  fassungen: objekt({ youtube: fassung, linkedin: fassung }),
  pruefung: objekt({ keinPatientenbezug: janein, wortlautGelesen: janein }),
  heygen: objekt({ avatarId: text({ max: 300 }), stimmeId: text({ max: 300 }) }),
  renders: eindeutig(liste(render)),
  lernlog: eindeutig(liste(lernlogEintrag)),
});

const alsUngueltig = <T>(pruefer: Pruefer<T>, wert: unknown, pfad = ""): T => {
  try {
    return pruefer(wert, pfad);
  } catch (e) {
    if (e instanceof FormFehler) throw ungueltig(e.message);
    throw e;
  }
};

export const pruefeProjekt = (wert: unknown): Projekt => alsUngueltig(projekt, wert);

export const THEMA_STANDARD: Omit<Thema, "titel"> = {
  zielgruppe: "Medizinstudierende",
  lernziel: "",
  sprache: "de",
  notizen: "",
  zielminuten: 6,
};

/** Ergänzt fehlende Felder. Vorhandene, aber falsche Werte werden abgelehnt. */
export function neuesThema(wert: unknown): Thema {
  if (typeof wert !== "object" || wert === null || Array.isArray(wert)) throw ungueltig("Es fehlt das Thema mit einem Titel.");
  const angaben = Object.fromEntries(Object.entries(wert).filter(([, v]) => v !== undefined));
  return alsUngueltig(thema, { titel: "", ...THEMA_STANDARD, ...angaben }, "Thema");
}

export function neuesProjekt(id: string, themaWert: Thema, jetzt = new Date().toISOString()): Projekt {
  return {
    schemaVersion: 1,
    id,
    revision: 1,
    erstelltAm: jetzt,
    aktualisiertAm: jetzt,
    thema: themaWert,
    quellen: [],
    skript: { abschnitte: [] },
    aussagen: [],
    fassungen: { youtube: { szenen: [] }, linkedin: { szenen: [] } },
    pruefung: { keinPatientenbezug: false, wortlautGelesen: false },
    heygen: { avatarId: "", stimmeId: "" },
    renders: [],
    lernlog: [],
  };
}
