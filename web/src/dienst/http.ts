import { AppFehler } from "../../../shared/fehler.ts";
import { ladeHerunter, type Dienst } from "./typ.ts";

async function ruf<T>(methode: string, pfad: string, inhalt?: unknown): Promise<T> {
  const datei = inhalt instanceof Blob;
  let antwort: Response;
  let text: string;
  try {
    antwort = await fetch(`/api${pfad}`, {
      method: methode,
      headers: inhalt === undefined ? {} : { "Content-Type": datei ? inhalt.type : "application/json" },
      body: inhalt === undefined ? null : datei ? inhalt : JSON.stringify(inhalt),
    });
    text = await antwort.text();
  } catch {
    throw new AppFehler(0, "netz", "Die App ist nicht erreichbar. Läuft „npm start“ noch?");
  }
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new AppFehler(antwort.status, "antwort", "Die App hat unerwartet geantwortet. Lade die Seite neu.");
  }
  if (!antwort.ok) {
    const f = (json as { fehler?: { code: string; nachricht: string } } | null)?.fehler;
    throw new AppFehler(antwort.status, f?.code ?? "unbekannt", f?.nachricht ?? `Die App hat mit Status ${antwort.status} geantwortet.`);
  }
  return json as T;
}

const p = (id: string) => `/projekte/${encodeURIComponent(id)}`;

export const dienst: Dienst = {
  demo: false,
  startId: null,
  status: () => ruf("GET", "/status"),
  liste: () => ruf("GET", "/projekte"),
  anlegen: (titel) => ruf("POST", "/projekte", { thema: { titel } }),
  laden: (id) => ruf("GET", p(id)),
  speichern: (projekt) => ruf("PUT", p(projekt.id), projekt),
  loeschen: (id) => ruf("DELETE", p(id)),
  ki: (id, motor, ziel) => ruf("POST", `${p(id)}/ki`, { motor, ...ziel }),
  kiPrompt: async (id, { aufgabe, format, szeneId }) => {
    const suche = new URLSearchParams({ aufgabe, format, ...(szeneId ? { szeneId } : {}) });
    return (await ruf<{ prompt: string }>("GET", `${p(id)}/ki/prompt?${suche}`)).prompt;
  },
  kiEinfuegen: (id, ziel, antwort) => ruf("POST", `${p(id)}/ki/einfuegen`, { ...ziel, antwort }),
  bild: (id, format, szeneId, datei) => ruf("POST", `${p(id)}/bilder?${new URLSearchParams({ szeneId, format })}`, datei),
  medienUrl: (id, datei) => `/api${p(id)}/medien/${encodeURIComponent(datei)}`,
  heygenPrompt: async (id, format) => (await ruf<{ prompt: string }>("GET", `${p(id)}/heygen/prompt?format=${format}`)).prompt,
  avatare: () => ruf("GET", "/heygen/avatare"),
  stimmen: (sprache) => ruf("GET", `/heygen/stimmen?sprache=${sprache}`),
  vorschau: (id, format, weg) => ruf("POST", `${p(id)}/heygen/vorschau`, { format, weg }),
  render: (id, format, weg, bestaetigung) => ruf("POST", `${p(id)}/heygen/render`, { format, weg, bestaetigung }),
  aktualisieren: (id, renderId) => ruf("POST", `${p(id)}/renders/${renderId}/aktualisieren`),
  wiederholen: (id, renderId) => ruf("POST", `${p(id)}/renders/${renderId}/wiederholen`),
  paket: (id, format) => ruf("GET", `${p(id)}/paket?format=${format}`),
  paketLaden: async (id, format) => {
    await ruf("GET", `${p(id)}/paket?format=${format}`); // meldet Fehler, bevor der Browser lädt
    ladeHerunter(`/api${p(id)}/paket.zip?format=${format}`, `avatorium-${format}.zip`);
  },
};
