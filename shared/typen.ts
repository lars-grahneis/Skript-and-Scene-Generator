/** Datenmodell nach docs/SPEC.md, Abschnitt 2. */
export const FORMATE = ["youtube", "linkedin"] as const;
export type Format = (typeof FORMATE)[number];

export const SPRACHEN = ["de", "en"] as const;
export type Sprache = (typeof SPRACHEN)[number];

export const QUELLENARTEN = ["leitlinie", "artikel", "buch", "web", "sonstige"] as const;
export const ABSCHNITTTYPEN = ["lernziel", "einstieg", "kernkonzept", "klinikbezug", "fehler", "abruffrage", "fazit"] as const;
export const SZENENARTEN = ["avatar", "bild"] as const;
export const BILDHERKUNFT = ["schema", "histologie", "foto", "sonstige"] as const;
export const WEGE = ["studio", "agent"] as const;
export const RENDERSTATUS = ["gesendet", "laeuft", "fertig", "fehlgeschlagen", "unklar"] as const;
export const AUFGABEN = ["quellen", "skript", "szenen", "kurzfassung", "szene"] as const;
export const MOTOREN = ["claude", "codex"] as const;

export type Weg = (typeof WEGE)[number];
export type Aufgabe = (typeof AUFGABEN)[number];
export type Motor = (typeof MOTOREN)[number];

export type Thema = {
  titel: string;
  zielgruppe: string;
  lernziel: string;
  sprache: Sprache;
  notizen: string;
  zielminuten: number;
};

export type Quelle = {
  id: string;
  titel: string;
  art: (typeof QUELLENARTEN)[number];
  registernummer: string;
  stand: string;
  url: string;
  geprueft: boolean;
};

export type Abschnitt = { id: string; typ: (typeof ABSCHNITTTYPEN)[number]; text: string };

export type Aussage = { id: string; text: string; quellenIds: string[]; geprueft: boolean };

export type Bild = {
  datei: string;
  herkunft: (typeof BILDHERKUNFT)[number];
  kiErzeugt: boolean;
  quelle: string;
  anonymisiert: boolean;
  rechteGeklaert: boolean;
};

export type Szene = {
  id: string;
  art: (typeof SZENENARTEN)[number];
  sprechtext: string;
  regie: string;
  bildidee: string;
  einblendung: string;
  standdauer: number;
  bild: Bild | null;
};

export type Render = {
  id: string;
  format: Format;
  weg: Weg;
  status: (typeof RENDERSTATUS)[number];
  idempotencyKey: string;
  sessionId: string | null;
  videoId: string | null;
  gestartetAm: string;
  dauerGeschaetzt: number;
  dauerEcht: number | null;
  kostenGeschaetztUsd: number | null;
  fehler: string | null;
  dateien: { video: string | null; untertitel: string | null };
};

export type LernlogEintrag = {
  id: string;
  datum: string;
  format: Format;
  kostenUsd: number | null;
  dauerGeschaetzt: number | null;
  dauerEcht: number | null;
  zuschauerbindungProzent: number | null;
  erkenntnis: string;
};

export type Projekt = {
  schemaVersion: 1;
  id: string;
  revision: number;
  erstelltAm: string;
  aktualisiertAm: string;
  thema: Thema;
  quellen: Quelle[];
  skript: { abschnitte: Abschnitt[] };
  aussagen: Aussage[];
  fassungen: Record<Format, { szenen: Szene[] }>;
  pruefung: { keinPatientenbezug: boolean; wortlautGelesen: boolean };
  heygen: { avatarId: string; stimmeId: string };
  renders: Render[];
  lernlog: LernlogEintrag[];
};

export type ProjektKurz = { id: string; titel: string; aktualisiertAm: string };

export type OffenerPunkt = { code: PruefCode; text: string; bezug: string | null };
export type PruefCode =
  | "keine_szenen"
  | "aussage_ohne_beleg"
  | "aussage_ungeprueft"
  | "patientenbezug_offen"
  | "wortlaut_offen"
  | "ki_histologie"
  | "histologie_nachweis"
  | "bildrechte_offen"
  | "bild_fehlt";
export type Pruefergebnis = { freigegeben: boolean; offen: OffenerPunkt[] };

export type ProgrammStatus = { verfuegbar: boolean; version: string | null };
export type Status = { claude: ProgrammStatus; codex: ProgrammStatus; heygen: { schluesselVorhanden: boolean } };
export type Avatar = { id: string; name: string; art: string; vorschaubild: string | null; standardstimme: string | null };
export type Stimme = { id: string; name: string; sprache: string; modus: string; eigene: boolean };
export type Vorschau = { anfrage: Record<string, unknown>; sekunden: number; kostenUsd: number | null; bestaetigung: string };
export type Paket = {
  titel: string;
  beschreibung: string;
  kapitel: { zeit: string; titel: string }[];
  linkedinText: string;
  kiHinweis: string;
  einblendungen: { zeit: string; text: string }[];
  quellen: { titel: string; art: Quelle["art"]; registernummer: string; stand: string; url: string }[];
};
