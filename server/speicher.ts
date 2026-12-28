import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, open, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bestaetigungenVerfallen, kiHistologieBleibt } from "../shared/bestaetigungen.ts";
import { AppFehler, nichtGefunden } from "../shared/fehler.ts";
import { BILDNAME, DATEINAME, neuesProjekt, pruefeProjekt } from "../shared/schema.ts";
import type { Projekt, ProjektKurz, Thema } from "../shared/typen.ts";

const PROJEKT_ID = /^[a-z0-9-]{1,64}$/;

export const neueId = () => randomBytes(8).toString("hex");

/** R-23: erst vollständig in eine temporäre Datei, dann umbenennen. */
export async function schreibeAtomar(ziel: string, inhalt: string | Uint8Array): Promise<void> {
  const tmp = `${ziel}.${randomUUID()}.tmp`;
  try {
    const datei = await open(tmp, "wx", 0o600);
    try {
      await datei.writeFile(inhalt);
      await datei.sync();
    } finally {
      await datei.close();
    }
    await rename(tmp, ziel);
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
}

/**
 * Ablage je Projekt:
 *   projekte/<id>/projekt.json
 *   projekte/<id>/medien/…
 *   projekte/<id>/anfragen/<renderId>.json   gesendete HeyGen-Anfrage für „wiederholen“
 */
export class Speicher {
  private readonly wurzel: string;
  private readonly sperren = new Map<string, Promise<unknown>>();

  constructor(datenordner: string) {
    this.wurzel = join(datenordner, "projekte");
  }

  async bereit(): Promise<void> {
    await mkdir(this.wurzel, { recursive: true, mode: 0o700 });
  }

  private ordner(id: string): string {
    if (!PROJEKT_ID.test(id)) throw nichtGefunden("Das Projekt");
    return join(this.wurzel, id);
  }

  medienpfad(id: string, datei: string): string {
    if (!DATEINAME.test(datei)) throw nichtGefunden("Die Datei");
    return join(this.ordner(id), "medien", datei);
  }

  private anfragepfad(id: string, renderId: string): string {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(renderId)) throw nichtGefunden("Der Render");
    return join(this.ordner(id), "anfragen", `${renderId}.json`);
  }

  /** Änderungen an einem Projekt laufen nacheinander. */
  private async nacheinander<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const vorher = this.sperren.get(id) ?? Promise.resolve();
    const lauf = vorher.then(fn, fn);
    const still = lauf.catch(() => undefined);
    this.sperren.set(id, still);
    try {
      return await lauf;
    } finally {
      if (this.sperren.get(id) === still) this.sperren.delete(id);
    }
  }

  async lade(id: string): Promise<Projekt> {
    let roh: string;
    try {
      roh = await readFile(join(this.ordner(id), "projekt.json"), "utf8");
    } catch (e) {
      if (["ENOENT", "ENOTDIR"].includes((e as NodeJS.ErrnoException).code ?? "")) throw nichtGefunden("Das Projekt");
      throw e;
    }
    try {
      return pruefeProjekt(JSON.parse(roh));
    } catch {
      throw new AppFehler(500, "projekt_beschaedigt", `Die Projektdatei ist beschädigt. Sie liegt unverändert unter projekte/${id}/projekt.json im Datenordner.`);
    }
  }

  private async ids(): Promise<string[]> {
    const eintraege = await readdir(this.wurzel, { withFileTypes: true });
    return eintraege.filter((e) => e.isDirectory() && PROJEKT_ID.test(e.name)).map((e) => e.name);
  }

  /** Alle lesbaren Projekte. Beschädigte werden übergangen und bleiben liegen. */
  async alle(): Promise<Projekt[]> {
    const ergebnisse = await Promise.allSettled((await this.ids()).map((id) => this.lade(id)));
    return ergebnisse.flatMap((e) => (e.status === "fulfilled" ? [e.value] : []));
  }

  async liste(): Promise<ProjektKurz[]> {
    return (await this.alle())
      .sort((a, b) => b.aktualisiertAm.localeCompare(a.aktualisiertAm))
      .map((p) => ({ id: p.id, titel: p.thema.titel, aktualisiertAm: p.aktualisiertAm }));
  }

  async anlegen(thema: Thema): Promise<Projekt> {
    const p = neuesProjekt(neueId(), thema);
    await mkdir(join(this.ordner(p.id), "medien"), { recursive: true });
    await this.schreibe(p);
    return p;
  }

  private schreibe(p: Projekt): Promise<void> {
    return schreibeAtomar(join(this.ordner(p.id), "projekt.json"), `${JSON.stringify(p, null, 2)}\n`);
  }

  /**
   * Einziger Weg, ein Projekt zu ändern. Setzt Revision und Zeit, lässt Bestätigungen verfallen
   * und räumt Bilder weg, die keine Szene mehr zeigt. Liefert `aendern` dasselbe Objekt, wird nichts geschrieben.
   */
  async aendere(id: string, aendern: (p: Projekt) => Projekt | Promise<Projekt>): Promise<Projekt> {
    return this.nacheinander(id, async () => {
      const alt = await this.lade(id);
      const roh = await aendern(alt);
      if (roh === alt) return alt;
      const neu: Projekt = {
        ...kiHistologieBleibt(alt, bestaetigungenVerfallen(alt, roh)),
        id: alt.id,
        erstelltAm: alt.erstelltAm,
        revision: alt.revision + 1,
        aktualisiertAm: new Date().toISOString(),
      };
      await this.schreibe(neu);
      await this.raeumeBilder(neu);
      return neu;
    });
  }

  private async raeumeBilder(p: Projekt): Promise<void> {
    const benutzt = new Set([...p.fassungen.youtube.szenen, ...p.fassungen.linkedin.szenen].map((s) => s.bild?.datei));
    const ordner = join(this.ordner(p.id), "medien");
    const dateien = await readdir(ordner).catch(() => []);
    await Promise.all(dateien.filter((d) => BILDNAME.test(d) && !benutzt.has(d)).map((d) => rm(join(ordner, d), { force: true })));
  }

  async loesche(id: string): Promise<void> {
    await this.nacheinander(id, async () => {
      const ordner = this.ordner(id);
      if (!(await stat(ordner).catch(() => null))) throw nichtGefunden("Das Projekt");
      await rm(ordner, { recursive: true, force: true });
    });
  }

  async legeBildAb(id: string, inhalt: Uint8Array, endung: "png" | "jpg"): Promise<string> {
    const datei = `bild-${randomUUID()}.${endung}`;
    await mkdir(join(this.ordner(id), "medien"), { recursive: true });
    await schreibeAtomar(this.medienpfad(id, datei), inhalt);
    return datei;
  }

  async leseMedium(id: string, datei: string): Promise<Buffer | null> {
    return readFile(this.medienpfad(id, datei)).catch(() => null);
  }

  async merkeAnfrage(id: string, renderId: string, anfrage: string): Promise<void> {
    const pfad = this.anfragepfad(id, renderId);
    await mkdir(join(pfad, ".."), { recursive: true });
    await schreibeAtomar(pfad, anfrage);
  }

  leseAnfrage(id: string, renderId: string): Promise<string | null> {
    return readFile(this.anfragepfad(id, renderId), "utf8").catch(() => null);
  }

  /** Schreibt eine Probedatei, für die Diagnose. */
  async beschreibbar(): Promise<boolean> {
    try {
      await this.bereit();
      const probe = join(this.wurzel, `.probe-${randomUUID()}`);
      await writeFile(probe, "");
      await rm(probe);
      return true;
    } catch {
      return false;
    }
  }
}
