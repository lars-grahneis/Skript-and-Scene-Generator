declare module "*/fakes/heygen.mjs" {
  type Anfrage = { methode: string; pfad: string; inhalt: Record<string, unknown> | null; rohtext: string | null; idem: string | null };
  export const TESTSCHLUESSEL: string;
  export function starteHeygen(): Promise<{
    basis: string;
    zustand: {
      anfragen: Anfrage[]; videoFehler: { status: number; code: string; message: string } | null; verbindungAbbrechen: boolean;
      statusFolge: string[]; eingebrannt: boolean;
    };
    renderAnfragen(): Anfrage[];
    stopp(): Promise<void>;
  }>;
}
