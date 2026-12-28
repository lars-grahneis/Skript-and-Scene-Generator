import { createWriteStream } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";
import type { ReadableStream } from "node:stream/web";
import { AppFehler } from "../shared/fehler.ts";
import type { Avatar, Sprache, Stimme } from "../shared/typen.ts";
import { ohneSchluessel, type Konfiguration } from "./konfiguration.ts";

type Json = Record<string, unknown>;
const istObjekt = (w: unknown): w is Json => typeof w === "object" && w !== null && !Array.isArray(w);
const alsText = (w: unknown): string | null => (typeof w === "string" && w !== "" ? w : null);

/** HeyGen hat geantwortet und abgelehnt. */
export class HeygenAblehnung extends Error {
  readonly status: number;
  readonly eindeutig: boolean;
  constructor(status: number, nachricht: string, eindeutig: boolean) {
    super(nachricht);
    this.status = status;
    /** `false`, wenn die Antwort nicht von HeyGen selbst stammt, etwa von einem Zwischenserver. */
    this.eindeutig = eindeutig;
  }
}

/** Keine oder keine lesbare Antwort. Ob HeyGen den Auftrag angenommen hat, ist offen. */
export class HeygenOhneAntwort extends Error {}

const LESEN_MS = 30_000;
const SENDEN_MS = 120_000;
const DATEI_MS = 15 * 60_000;

export class HeygenKlient {
  private readonly k: Konfiguration;
  constructor(k: Konfiguration) {
    this.k = k;
  }

  brauchtSchluessel(): void {
    if (!this.k.heygenSchluessel) throw new AppFehler(503, "heygen_schluessel_fehlt", "Es ist kein HeyGen-Schlüssel hinterlegt. Trage HEYGEN_API_KEY in die Datei .env ein und starte die App neu.");
  }

  private ablehnung(status: number, koerper: unknown): HeygenAblehnung {
    const fehler = istObjekt(koerper) && istObjekt(koerper["error"]) ? koerper["error"] : null;
    const grund = ohneSchluessel(alsText(fehler?.["message"]) ?? "", this.k).slice(0, 500);
    const nachricht =
      status === 401 ? "Der HeyGen-Schlüssel ist ungültig. Prüfe HEYGEN_API_KEY."
      : status === 402 ? "Das Guthaben bei HeyGen reicht nicht aus. Lade das API-Guthaben auf."
      : status === 429 ? "HeyGen meldet zu viele Anfragen. Warte kurz und versuche es dann erneut."
      : grund ? `HeyGen meldet: ${grund}`
      : `HeyGen hat mit Status ${status} geantwortet.`;
    return new HeygenAblehnung(status, nachricht, fehler !== null || status < 500);
  }

  /** Eine Anfrage, nie automatisch wiederholt. */
  private async anfrage(methode: "GET" | "POST", pfad: string, { inhalt, kopf = {}, ms = LESEN_MS }: { inhalt?: string | FormData; kopf?: Record<string, string>; ms?: number } = {}): Promise<Json> {
    this.brauchtSchluessel();
    let status: number;
    let ok: boolean;
    let koerper: unknown = null;
    try {
      const antwort = await fetch(this.k.heygenBasis + pfad, {
        method: methode,
        headers: { ...kopf, "X-Api-Key": this.k.heygenSchluessel },
        body: inhalt,
        redirect: "error",
        signal: AbortSignal.timeout(ms),
      });
      ({ status, ok } = antwort);
      const text = await antwort.text();
      try {
        koerper = JSON.parse(text);
      } catch {
        /* unten behandelt */
      }
    } catch {
      throw new HeygenOhneAntwort("HeyGen hat nicht geantwortet oder die Verbindung ist abgebrochen.");
    }
    if (!ok) throw this.ablehnung(status, koerper);
    if (!istObjekt(koerper)) throw new HeygenOhneAntwort("HeyGen hat eine unlesbare Antwort geschickt.");
    return koerper;
  }

  private async daten(pfad: string): Promise<Json> {
    const { data } = await this.anfrage("GET", pfad);
    if (!istObjekt(data)) throw new HeygenOhneAntwort("HeyGen hat eine unlesbare Antwort geschickt.");
    return data;
  }

  /** Liest alle Seiten einer Liste. */
  private async alleSeiten(pfad: string): Promise<Json[]> {
    const ergebnis: Json[] = [];
    const gesehen = new Set<string>();
    let token: string | null = null;
    do {
      const seite: Json = await this.anfrage("GET", token === null ? pfad : `${pfad}&token=${encodeURIComponent(token)}`);
      if (!Array.isArray(seite["data"])) throw new HeygenOhneAntwort("HeyGen hat eine unlesbare Liste geschickt.");
      ergebnis.push(...seite["data"].filter(istObjekt));
      token = seite["has_more"] === true ? alsText(seite["next_token"]) : null;
      if (token !== null && gesehen.has(token)) break;
      if (token !== null) gesehen.add(token);
    } while (token !== null);
    return ergebnis;
  }

  async avatare(): Promise<Avatar[]> {
    const looks = await this.alleSeiten("/v3/avatars/looks?ownership=private&limit=50");
    return looks.flatMap((l) => {
      const id = alsText(l["id"]);
      if (!id || l["status"] !== "completed") return [];
      return [{ id, name: alsText(l["name"]) ?? id, art: alsText(l["avatar_type"]) ?? "", vorschaubild: alsText(l["preview_image_url"]), standardstimme: alsText(l["default_voice_id"]) }];
    });
  }

  private async stimmenliste(suche: string, eigene: boolean): Promise<Stimme[]> {
    const stimmen = await this.alleSeiten(`/v3/models/audio/voices?${suche}`);
    return stimmen.flatMap((s) => {
      const id = alsText(s["voice_id"]);
      const status = s["status"];
      if (!id || (status !== undefined && status !== null && status !== "ACTIVE")) return [];
      return [{ id, name: alsText(s["name"]) ?? id, sprache: alsText(s["language"]) ?? "", modus: alsText(s["mode"]) ?? "", eigene }];
    });
  }

  eigeneStimmen = () => this.stimmenliste("type=private&limit=100", true);
  oeffentlicheStimmen = (sprache: Sprache) => this.stimmenliste(`type=public&language=${sprache}&limit=50`, false);

  async stimmen(sprache: Sprache): Promise<Stimme[]> {
    const [eigene, andere] = await Promise.all([this.eigeneStimmen(), this.oeffentlicheStimmen(sprache)]);
    const bekannt = new Set(eigene.map((s) => s.id));
    return [...eigene, ...andere.filter((s) => !bekannt.has(s.id))];
  }

  async ladeBildHoch(name: string, inhalt: Buffer): Promise<string> {
    const formular = new FormData();
    formular.append("file", new Blob([new Uint8Array(inhalt)], { type: name.endsWith(".png") ? "image/png" : "image/jpeg" }), name);
    const { data } = await this.anfrage("POST", "/v3/assets", { inhalt: formular, ms: SENDEN_MS });
    const id = istObjekt(data) ? alsText(data["asset_id"]) : null;
    if (!id) throw new HeygenOhneAntwort("HeyGen hat für das Bild keine Kennung geliefert.");
    return id;
  }

  /** Der kostenpflichtige Aufruf. */
  async sende(pfad: string, inhalt: string, idempotencyKey: string): Promise<{ videoId: string | null; sessionId: string | null }> {
    const { data } = await this.anfrage("POST", pfad, { inhalt, kopf: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey }, ms: SENDEN_MS });
    const videoId = istObjekt(data) ? alsText(data["video_id"]) : null;
    const sessionId = istObjekt(data) ? alsText(data["session_id"]) : null;
    if (!videoId && !sessionId) throw new HeygenOhneAntwort("HeyGen hat keine Kennung für das Video geliefert.");
    return { videoId, sessionId };
  }

  async sitzung(id: string): Promise<{ status: string; videoId: string | null }> {
    const d = await this.daten(`/v3/video-agents/${encodeURIComponent(id)}`);
    return { status: alsText(d["status"]) ?? "", videoId: alsText(d["video_id"]) };
  }

  async video(id: string) {
    const d = await this.daten(`/v3/videos/${encodeURIComponent(id)}`);
    return {
      status: alsText(d["status"]) ?? "",
      videoUrl: alsText(d["video_url"]),
      eingebranntUrl: alsText(d["captioned_video_url"]),
      untertitelUrl: alsText(d["subtitle_url"]),
      dauer: typeof d["duration"] === "number" && d["duration"] >= 0 ? d["duration"] : null,
      fehler: ohneSchluessel(alsText(d["failure_message"]) ?? alsText(d["failure_code"]) ?? "HeyGen nennt keinen Grund.", this.k).slice(0, 500),
    };
  }

  /** Lädt eine fertige Datei. Der Schlüssel geht hier nicht mit, die Links sind bereits signiert. */
  async ladeDatei(url: string, ziel: string): Promise<void> {
    const tmp = `${ziel}.${randomUUID()}.tmp`;
    try {
      if (!/^https?:\/\//.test(url)) throw new Error("Adresse");
      const antwort = await fetch(url, { signal: AbortSignal.timeout(DATEI_MS) });
      if (!antwort.ok || !antwort.body) throw new Error("Status");
      await pipeline(Readable.fromWeb(antwort.body as ReadableStream<Uint8Array>), createWriteStream(tmp, { flags: "wx", mode: 0o600 }));
      await rename(tmp, ziel);
    } catch {
      await rm(tmp, { force: true });
      throw new HeygenOhneAntwort("Das Video ist fertig, ließ sich aber nicht herunterladen. Frage den Status erneut ab.");
    }
  }
}

/** Übersetzt Fehler beim reinen Lesen in eine Antwort der App. */
export const alsAppFehler = (e: unknown): unknown =>
  e instanceof HeygenAblehnung || e instanceof HeygenOhneAntwort ? new AppFehler(502, "heygen_fehler", e.message) : e;
