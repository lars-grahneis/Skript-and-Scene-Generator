import schema1 from "../../../demo/medien/schema-praevalenz-1.png";
import schema20 from "../../../demo/medien/schema-praevalenz-20.png";
import vorlage from "../../../demo/projekt.json";
import { naechsterStand } from "../../../shared/bestaetigungen.ts";
import { AppFehler, nichtGefunden } from "../../../shared/fehler.ts";
import { heygenPrompt } from "../../../shared/heygen-prompt.ts";
import { kiPrompt } from "../../../shared/ki-prompt.ts";
import { leseEingefuegt } from "../../../shared/ki-schema.ts";
import { uebernehmeKi } from "../../../shared/ki-uebernahme.ts";
import { bauePaket, paketDateien } from "../../../shared/paket.ts";
import { pruefe } from "../../../shared/pruefung.ts";
import { neuesProjekt, neuesThema, pruefeProjekt } from "../../../shared/schema.ts";
import type { Bild, Format, Projekt } from "../../../shared/typen.ts";
import { zip } from "../../../shared/zip.ts";
import { neueId } from "../hilfen.ts";
import { ladeHerunter, type Dienst } from "./typ.ts";

const start = pruefeProjekt(vorlage);
const projekte = new Map<string, Projekt>([[start.id, start]]);
const medien = new Map<string, string>([["schema-praevalenz-1.png", schema1], ["schema-praevalenz-20.png", schema20]]);

const lade = (id: string) => {
  const p = projekte.get(id);
  if (!p) throw nichtGefunden("Das Projekt");
  return p;
};
const aendere = (id: string, fn: (p: Projekt) => Projekt) => {
  const alt = lade(id);
  const neu = naechsterStand(alt, fn(alt));
  projekte.set(id, neu);
  return neu;
};
const freigegeben = (id: string, format: Format) => {
  const p = lade(id);
  if (!pruefe(p, format).freigegeben) throw new AppFehler(409, "pruefung_offen", "Die fachliche Prüfung ist noch offen.");
  return p;
};
const nurLokal = async (): Promise<never> => {
  throw new AppFehler(503, "demo", "Das geht nur in der lokalen Version. Die Demo ruft weder KI noch HeyGen auf.");
};

/** Alles bleibt im Speicher dieses Browsertabs. Es gibt keine Anfragen nach außen. */
export const dienst: Dienst = {
  demo: true,
  startId: start.id,
  status: async () => ({ claude: { verfuegbar: false, version: null }, codex: { verfuegbar: false, version: null }, heygen: { schluesselVorhanden: false } }),
  liste: async () =>
    [...projekte.values()].sort((a, b) => b.aktualisiertAm.localeCompare(a.aktualisiertAm)).map((p) => ({ id: p.id, titel: p.thema.titel, aktualisiertAm: p.aktualisiertAm })),
  anlegen: async (titel) => {
    const p = neuesProjekt(neueId(), neuesThema({ titel }));
    projekte.set(p.id, p);
    return p;
  },
  laden: async (id) => lade(id),
  speichern: async (projekt) =>
    aendere(projekt.id, (stand) => {
      if (projekt.revision !== stand.revision) throw new AppFehler(409, "veraltet", "Das Projekt wurde inzwischen geändert.");
      return pruefeProjekt({ ...projekt, renders: stand.renders });
    }),
  loeschen: async (id) => void projekte.delete(id),
  ki: nurLokal,
  kiPrompt: async (id, ziel) => kiPrompt(lade(id), ziel).prompt,
  kiEinfuegen: async (id, ziel, antwort) => aendere(id, (p) => uebernehmeKi(p, ziel, leseEingefuegt(ziel.aufgabe, antwort), neueId)),
  bild: async (id, format, szeneId, datei) => {
    const name = `bild-${neueId()}.${datei.type === "image/png" ? "png" : "jpg"}`;
    medien.set(name, URL.createObjectURL(datei));
    const bild: Bild = { datei: name, herkunft: "sonstige", kiErzeugt: false, quelle: "", anonymisiert: false, rechteGeklaert: false };
    return aendere(id, (p) => ({
      ...p,
      fassungen: { ...p.fassungen, [format]: { szenen: p.fassungen[format].szenen.map((s) => (s.id === szeneId ? { ...s, bild } : s)) } },
    }));
  },
  medienUrl: (_id, datei) => medien.get(datei) ?? "",
  heygenPrompt: async (id, format) => heygenPrompt(freigegeben(id, format), format),
  avatare: nurLokal,
  stimmen: nurLokal,
  vorschau: nurLokal,
  render: nurLokal,
  aktualisieren: nurLokal,
  wiederholen: nurLokal,
  paket: async (id, format) => bauePaket(freigegeben(id, format), format),
  paketLaden: async (id, format) => {
    const p = freigegeben(id, format);
    const url = URL.createObjectURL(new Blob(zip(paketDateien(bauePaket(p, format), p.thema.sprache)), { type: "application/zip" }));
    ladeHerunter(url, `avatorium-${format}.zip`);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};
