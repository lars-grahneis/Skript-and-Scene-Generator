/** Fehler mit HTTP-Status, Kennung und deutscher Nachricht für die Oberfläche. */
export class AppFehler extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, nachricht: string) {
    super(nachricht);
    this.name = "AppFehler";
    this.status = status;
    this.code = code;
  }
}

export const ungueltig = (nachricht: string) => new AppFehler(400, "ungueltig", nachricht);
export const nichtGefunden = (was: string) => new AppFehler(404, "nicht_gefunden", `${was} wurde nicht gefunden.`);
