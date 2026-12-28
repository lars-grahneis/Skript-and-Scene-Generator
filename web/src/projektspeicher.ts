import { bestaetigungenVerfallen, kiHistologieBleibt } from "../../shared/bestaetigungen.ts";
import { AppFehler } from "../../shared/fehler.ts";
import type { Projekt } from "../../shared/typen.ts";
import type { Dienst } from "./dienst/typ.ts";
import { gleich, nachricht } from "./hilfen.ts";

export type Speicherstatus = "gespeichert" | "speichert" | "fehler";
export type Stand = { projekt: Projekt; status: Speicherstatus; fehler: string | null; konflikt: Projekt | null };

const WARTEN_MS = 500;
const ERNEUT_MS = 5_000;

/** Was der Server verwaltet und die Oberfläche nur übernimmt. */
const mitKopf = (inhalt: Projekt, kopf: Projekt): Projekt => ({
  ...inhalt, id: kopf.id, revision: kopf.revision, erstelltAm: kopf.erstelltAm, aktualisiertAm: kopf.aktualisiertAm, renders: kopf.renders,
});
const gleicherInhalt = (a: Projekt, b: Projekt) => gleich(mitKopf(a, b), b);

/** Führt zwei Stände zusammen, die von `basis` ausgehen. `null`, wenn beide denselben Bereich verändert haben. */
export function zusammenfuehren(basis: Projekt, lokal: Projekt, server: Projekt): Projekt | null {
  let konflikt = false;
  const waehle = <T>(b: T, l: T, s: T): T => {
    if (gleich(l, b) || gleich(l, s)) return s;
    if (gleich(s, b)) return l;
    konflikt = true;
    return l;
  };
  const p: Projekt = {
    ...server,
    thema: waehle(basis.thema, lokal.thema, server.thema),
    quellen: waehle(basis.quellen, lokal.quellen, server.quellen),
    skript: waehle(basis.skript, lokal.skript, server.skript),
    aussagen: waehle(basis.aussagen, lokal.aussagen, server.aussagen),
    fassungen: {
      youtube: waehle(basis.fassungen.youtube, lokal.fassungen.youtube, server.fassungen.youtube),
      linkedin: waehle(basis.fassungen.linkedin, lokal.fassungen.linkedin, server.fassungen.linkedin),
    },
    heygen: waehle(basis.heygen, lokal.heygen, server.heygen),
    lernlog: waehle(basis.lernlog, lokal.lernlog, server.lernlog),
    // Im Zweifel gilt eine Bestätigung nicht.
    pruefung: gleich(server.pruefung, basis.pruefung)
      ? lokal.pruefung
      : {
          keinPatientenbezug: lokal.pruefung.keinPatientenbezug && server.pruefung.keinPatientenbezug,
          wortlautGelesen: lokal.pruefung.wortlautGelesen && server.pruefung.wortlautGelesen,
        },
  };
  return konflikt ? null : p;
}

/**
 * Hält den Stand im Browser und speichert ohne Knopfdruck.
 * `basis` ist der letzte Stand des Servers, `stand.projekt` das, was auf dem Bildschirm steht.
 */
export class ProjektSpeicher {
  private basis: Projekt;
  private stand: Stand;
  private uhr: ReturnType<typeof setTimeout> | undefined;
  private lauf: Promise<boolean> | null = null;
  private readonly hoerer = new Set<() => void>();

  constructor(private readonly dienst: Dienst, projekt: Projekt) {
    this.basis = projekt;
    this.stand = { projekt, status: "gespeichert", fehler: null, konflikt: null };
  }

  readonly abonniere = (fn: () => void) => {
    this.hoerer.add(fn);
    return () => void this.hoerer.delete(fn);
  };
  readonly lies = () => this.stand;

  private setze(teil: Partial<Stand>) {
    this.stand = { ...this.stand, ...teil };
    this.hoerer.forEach((fn) => fn());
  }

  get offen(): boolean {
    return !gleicherInhalt(this.stand.projekt, this.basis);
  }

  /** Eine Änderung hebt betroffene Bestätigungen sofort auf, nicht erst nach der Antwort des Servers. */
  aendere(fn: (p: Projekt) => Projekt): void {
    const alt = this.stand.projekt;
    const projekt = kiHistologieBleibt(this.basis, bestaetigungenVerfallen(alt, fn(alt)));
    this.setze({ projekt, status: this.stand.konflikt ? "fehler" : "speichert" });
    this.plane(WARTEN_MS);
  }

  private plane(ms: number) {
    clearTimeout(this.uhr);
    if (!this.stand.konflikt) this.uhr = setTimeout(() => void this.speichere(), ms);
  }

  /** Speichert sofort. `true`, wenn danach nichts mehr offen ist. */
  speichere(): Promise<boolean> {
    clearTimeout(this.uhr);
    this.lauf ??= this.schleife().finally(() => (this.lauf = null));
    return this.lauf;
  }

  private async schleife(): Promise<boolean> {
    let gleicherStand = 0;
    while (this.offen) {
      if (this.stand.konflikt) return false;
      const gesendet = this.stand.projekt;
      this.setze({ status: "speichert" });
      try {
        const antwort = await this.dienst.speichern(mitKopf(gesendet, this.basis));
        if (antwort.revision > this.basis.revision) this.basis = antwort;
        // Hat der Server eine Bestätigung aufgehoben, die nach der Änderung gesetzt wurde, speichert die Schleife sie ein zweites Mal.
        // Weicht er dann immer noch ab, gilt sein Stand.
        gleicherStand = gleicherInhalt(this.stand.projekt, gesendet) ? gleicherStand + 1 : 0;
        this.setze({ projekt: gleicherStand >= 2 ? this.basis : mitKopf(this.stand.projekt, this.basis), fehler: null });
      } catch (e) {
        if (e instanceof AppFehler && e.code === "veraltet" && (await this.gleicheAb())) continue;
        if (this.stand.konflikt) return false;
        const netz = e instanceof AppFehler && e.code === "netz";
        this.setze({
          status: "fehler",
          fehler: netz
            ? "Nicht gespeichert: Die App ist nicht erreichbar. Starte sie mit „npm start“. Lass diese Seite offen, deine Eingaben bleiben hier und werden dann von selbst gespeichert."
            : `Nicht gespeichert: ${nachricht(e)} Deine Eingaben bleiben hier. Nach der Korrektur wird erneut gespeichert.`,
        });
        if (netz) this.plane(ERNEUT_MS);
        return false;
      }
    }
    this.setze({ status: "gespeichert", fehler: null });
    return true;
  }

  private async gleicheAb(): Promise<boolean> {
    try {
      this.uebernehme(await this.dienst.laden(this.basis.id));
      return this.stand.konflikt === null;
    } catch {
      return false;
    }
  }

  /** Übernimmt einen neueren Stand des Servers, ohne eigene offene Eingaben zu verlieren. */
  uebernehme(server: Projekt): void {
    if (server.revision <= this.basis.revision) return;
    const projekt = zusammenfuehren(this.basis, this.stand.projekt, server);
    if (!projekt) {
      clearTimeout(this.uhr);
      this.setze({
        status: "fehler",
        konflikt: server,
        fehler: "Nicht gespeichert: Dieses Projekt wurde an anderer Stelle geändert, zum Beispiel in einem zweiten Tab. Deine Eingaben sind noch hier. Entscheide, welcher Stand gelten soll.",
      });
      return;
    }
    this.basis = server;
    this.setze({ projekt });
    if (this.offen) this.plane(WARTEN_MS);
    else if (!this.lauf) this.setze({ status: "gespeichert", fehler: null });
  }

  loeseKonflikt(wahl: "meiner" | "anderer"): void {
    const server = this.stand.konflikt;
    if (!server) return;
    this.basis = server;
    this.setze({ projekt: wahl === "meiner" ? mitKopf(this.stand.projekt, server) : server, konflikt: null, fehler: null, status: "speichert" });
    void this.speichere();
  }

  /** Speichert zuerst offene Eingaben und führt dann eine Aktion aus, die den gespeicherten Stand braucht. */
  async nachSpeichern<T>(aktion: () => Promise<T>): Promise<T> {
    if (!(await this.speichere())) throw new Error("Zuerst muss das Projekt gespeichert sein. Behebe den angezeigten Fehler.");
    return aktion();
  }

  async neuLaden(): Promise<void> {
    this.uebernehme(await this.dienst.laden(this.basis.id));
  }
}
