import { randomUUID } from "node:crypto";
import { gesamtDauer } from "../shared/dauer.ts";
import { AppFehler, nichtGefunden } from "../shared/fehler.ts";
import { heygenPrompt } from "../shared/heygen-prompt.ts";
import type { Format, Projekt, Render, Vorschau, Weg } from "../shared/typen.ts";
import { HeygenAblehnung, HeygenKlient, HeygenOhneAntwort, alsAppFehler } from "./heygen.ts";
import type { Konfiguration } from "./konfiguration.ts";
import type { Speicher } from "./speicher.ts";

const MAX_SZENEN = 50;
const MAX_ZEICHEN = 5_000;
const LOKAL = "lokal:";
/** HeyGen merkt sich den Schlüssel 24 Stunden. Mit Abstand davor ist Schluss, danach könnte ein zweites Video entstehen. */
const WIEDERHOLEN_BIS_MS = 23 * 60 * 60_000;

const PFAD: Record<Weg, string> = { studio: "/v3/videos", agent: "/v3/video-agents" };
const grenze = (text: string) => new AppFehler(422, "heygen_limit", text);

type Anfrage = Record<string, unknown>;
type Zusage = { projektId: string; format: Format; weg: Weg; anfrage: string; professionell: boolean };

/** R-54. Bilder stehen als `lokal:<datei>` darin, bis sie hochgeladen sind. */
export function studioAnfrage(p: Projekt, format: Format, professionell: boolean): Anfrage {
  const { szenen } = p.fassungen[format];
  if (szenen.length > MAX_SZENEN) throw grenze(`HeyGen erlaubt höchstens ${MAX_SZENEN} Szenen, diese Fassung hat ${szenen.length}.`);
  // Eine professionelle Stimme arbeitet nur ohne Angabe des Modells.
  const stimme = {
    voice_id: p.heygen.stimmeId,
    voice_settings: { engine_settings: professionell ? { engine_type: "heygen_voice" } : { engine_type: "heygen_voice", model: "heygen-voice-1" } },
  };
  return {
    type: "studio",
    title: p.thema.titel,
    aspect_ratio: format === "youtube" ? "16:9" : "9:16",
    resolution: "1080p",
    caption: format === "youtube" ? { file_format: "srt" } : { file_format: "srt", style: "default" },
    scenes: szenen.map((s, i) => {
      const spricht = s.sprechtext.trim() !== "";
      if (s.sprechtext.length > MAX_ZEICHEN) throw grenze(`Szene ${i + 1} hat mehr als 5.000 Zeichen Sprechtext. Teile sie.`);
      if (s.art === "avatar") {
        if (!spricht) throw grenze(`Szene ${i + 1} ist eine Avatarszene ohne Sprechtext. Ergänze Text oder lösche sie.`);
        return { type: "avatar_video", input: { type: "avatar", avatar_id: p.heygen.avatarId, script: s.sprechtext, ...stimme } };
      }
      const bild = { type: "image", source: { type: "asset_id", asset_id: `${LOKAL}${s.bild?.datei ?? ""}` } };
      return spricht ? { ...bild, script: s.sprechtext, ...stimme } : { ...bild, duration: s.standdauer };
    }),
  };
}

export const agentAnfrage = (p: Projekt, format: Format): Anfrage => ({
  prompt: heygenPrompt(p, format),
  mode: "generate",
  avatar_id: p.heygen.avatarId,
  voice_id: p.heygen.stimmeId,
  orientation: format === "youtube" ? "landscape" : "portrait",
});

const baue = (p: Projekt, format: Format, weg: Weg, professionell: boolean) => (weg === "studio" ? studioAnfrage(p, format, professionell) : agentAnfrage(p, format));

const lokaleBilder = (p: Projekt, format: Format) => [...new Set(p.fassungen[format].szenen.flatMap((s) => (s.art === "bild" && s.bild ? [s.bild.datei] : [])))];

export class Renderdienst {
  private readonly zusagen = new Map<string, Zusage>();
  private readonly abfragen = new Map<string, Promise<Render>>();

  constructor(
    private readonly k: Konfiguration,
    private readonly speicher: Speicher,
    private readonly heygen: HeygenKlient,
  ) {}

  /** Nach einem Abbruch mitten im Senden ist offen, ob HeyGen den Auftrag hat. */
  async nachNeustart(): Promise<void> {
    for (const p of await this.speicher.alle()) {
      for (const r of p.renders) {
        if (r.status !== "gesendet") continue;
        const gesendet = (await this.speicher.leseAnfrage(p.id, r.id)) !== null;
        await this.aktualisiere(p.id, r.id, (x) => ({
          ...x,
          status: gesendet ? "unklar" : "fehlgeschlagen",
          fehler: gesendet ? "Die App wurde beim Senden beendet. Ob HeyGen den Auftrag hat, ist offen." : "Die App wurde beendet, bevor etwas an HeyGen ging.",
        }));
      }
    }
  }

  private async istProfessionell(p: Projekt): Promise<boolean> {
    const { stimmeId } = p.heygen;
    try {
      const eigene = (await this.heygen.eigeneStimmen()).find((s) => s.id === stimmeId);
      const stimme = eigene ?? (await this.heygen.oeffentlicheStimmen(p.thema.sprache)).find((s) => s.id === stimmeId);
      return stimme?.modus === "professional";
    } catch (e) {
      // Mit ungültigem Schlüssel lehnt HeyGen auch den Render ab. Dort steht dann die Erklärung.
      if (e instanceof HeygenAblehnung && e.status === 401) return false;
      throw alsAppFehler(e);
    }
  }

  async vorschau(p: Projekt, format: Format, weg: Weg): Promise<Vorschau> {
    this.heygen.brauchtSchluessel();
    if (!p.heygen.avatarId.trim() || !p.heygen.stimmeId.trim()) throw new AppFehler(422, "avatar_fehlt", "Wähle zuerst Avatar und Stimme.");
    baue(p, format, weg, false); // Grenzen prüfen, bevor HeyGen gefragt wird
    if (weg === "studio") {
      for (const datei of lokaleBilder(p, format)) {
        if (!(await this.speicher.leseMedium(p.id, datei))) throw new AppFehler(422, "bilddatei_fehlt", `Die Bilddatei ${datei} fehlt im Datenordner. Lade das Bild in der Szene erneut hoch.`);
      }
    }
    const professionell = weg === "studio" && (await this.istProfessionell(p));
    const anfrage = baue(p, format, weg, professionell);
    const bestaetigung = randomUUID();
    for (const [schluessel, z] of this.zusagen) if (z.projektId === p.id && z.format === format && z.weg === weg) this.zusagen.delete(schluessel);
    this.zusagen.set(bestaetigung, { projektId: p.id, format, weg, anfrage: JSON.stringify(anfrage), professionell });
    return { anfrage, ...this.schaetzung(p, format), bestaetigung };
  }

  private schaetzung(p: Projekt, format: Format) {
    const sekunden = gesamtDauer(p.fassungen[format].szenen, p.thema.sprache);
    const { usdProMinute } = this.k;
    return { sekunden, kostenUsd: usdProMinute === null ? null : Math.round((sekunden / 60) * usdProMinute * 100) / 100 };
  }

  async starte(projektId: string, format: Format, weg: Weg, bestaetigung: string, pruefeFreigabe: (p: Projekt) => void): Promise<Render> {
    this.heygen.brauchtSchluessel();
    const zusage = this.zusagen.get(bestaetigung);
    this.zusagen.delete(bestaetigung); // gilt genau einmal
    const abgelaufen = () => new AppFehler(409, "bestaetigung_ungueltig", "Die Bestätigung gilt nicht mehr. Lade die Vorschau neu und bestätige dann. An HeyGen ging nichts.");
    if (!zusage || zusage.projektId !== projektId || zusage.format !== format || zusage.weg !== weg) throw abgelaufen();

    const renderId = randomUUID();
    let anfrage: Anfrage = {};
    // Prüfung und Eintrag geschehen unter derselben Sperre, damit sich dazwischen nichts ändert.
    const p = await this.speicher.aendere(projektId, (stand) => {
      pruefeFreigabe(stand);
      anfrage = baue(stand, format, weg, zusage.professionell);
      if (JSON.stringify(anfrage) !== zusage.anfrage) throw abgelaufen();
      const { sekunden, kostenUsd } = this.schaetzung(stand, format);
      const neu: Render = {
        id: renderId, format, weg, status: "gesendet", idempotencyKey: randomUUID(), sessionId: null, videoId: null,
        gestartetAm: new Date().toISOString(), dauerGeschaetzt: sekunden, dauerEcht: null, kostenGeschaetztUsd: kostenUsd,
        fehler: null, dateien: { video: null, untertitel: null },
      };
      return { ...stand, renders: [...stand.renders, neu] };
    });

    if (weg === "studio") {
      try {
        const kennungen = new Map<string, string>();
        for (const datei of lokaleBilder(p, format)) {
          const inhalt = await this.speicher.leseMedium(projektId, datei);
          if (!inhalt) throw new HeygenOhneAntwort(`Die Bilddatei ${datei} fehlt.`);
          kennungen.set(LOKAL + datei, await this.heygen.ladeBildHoch(datei, inhalt));
        }
        for (const s of anfrage["scenes"] as { source?: { asset_id: string } }[]) if (s.source) s.source.asset_id = kennungen.get(s.source.asset_id) ?? "";
      } catch (e) {
        if (!(e instanceof HeygenAblehnung || e instanceof HeygenOhneAntwort)) throw e;
        return this.aktualisiere(projektId, renderId, (r) => ({ ...r, status: "fehlgeschlagen", fehler: `Ein Bild ließ sich nicht hochladen, das Video wurde nicht beauftragt. ${e.message}` }));
      }
    }
    await this.speicher.merkeAnfrage(projektId, renderId, JSON.stringify(anfrage));
    return this.sende(projektId, renderId, false);
  }

  private async sende(projektId: string, renderId: string, erneut: boolean): Promise<Render> {
    const { r: render } = await this.finde(projektId, renderId);
    const inhalt = await this.speicher.leseAnfrage(projektId, renderId);
    if (inhalt === null) return this.aktualisiere(projektId, renderId, (r) => ({ ...r, status: "unklar", fehler: "Die gesendete Anfrage ist nicht mehr vorhanden. Prüfe in deinem HeyGen-Konto, ob das Video entsteht." }));
    try {
      const kennung = await this.heygen.sende(PFAD[render.weg], inhalt, render.idempotencyKey);
      return await this.aktualisiere(projektId, renderId, (r) => ({ ...r, ...kennung, status: "laeuft", fehler: null }));
    } catch (e) {
      if (e instanceof HeygenAblehnung) {
        // Beim erneuten Senden sagen 401, 403, 409 und 429 nichts darüber, ob der erste Versuch ankam.
        const offen = !e.eindeutig || (erneut && (e.status >= 500 || [401, 403, 409, 429].includes(e.status)));
        return this.aktualisiere(projektId, renderId, (r) => ({ ...r, status: offen ? "unklar" : "fehlgeschlagen", fehler: e.message }));
      }
      if (e instanceof HeygenOhneAntwort) return this.aktualisiere(projektId, renderId, (r) => ({ ...r, status: "unklar", fehler: `${e.message} Ob das Video entsteht, ist offen.` }));
      throw e;
    }
  }

  async wiederhole(projektId: string, renderId: string): Promise<Render> {
    await this.finde(projektId, renderId);
    this.heygen.brauchtSchluessel();
    const vorhanden = (await this.speicher.leseAnfrage(projektId, renderId)) !== null;
    // Der Wechsel auf „gesendet“ unter der Sperre verhindert, dass zwei Klicks zweimal senden.
    await this.aktualisiere(projektId, renderId, (r) => {
      const nein = (text: string) => new AppFehler(409, "nicht_erlaubt", text);
      if (r.status !== "unklar") throw nein("Erneut senden geht nur, wenn der Ausgang unklar ist.");
      if (!vorhanden || Date.now() - Date.parse(r.gestartetAm) > WIEDERHOLEN_BIS_MS)
        throw nein("Der Auftrag ist zu alt für ein sicheres Wiederholen, es könnte ein zweites Video entstehen. Prüfe in deinem HeyGen-Konto, ob das Video da ist.");
      return { ...r, status: "gesendet", fehler: null };
    });
    return this.sende(projektId, renderId, true);
  }

  /** Fragt einmal ab. Gleichzeitige Abfragen desselben Renders teilen sich das Ergebnis. */
  frageAb(projektId: string, renderId: string): Promise<Render> {
    const schluessel = `${projektId}/${renderId}`;
    const laufend = this.abfragen.get(schluessel);
    if (laufend) return laufend;
    const neu = this.abfrage(projektId, renderId).finally(() => this.abfragen.delete(schluessel));
    this.abfragen.set(schluessel, neu);
    return neu;
  }

  private async abfrage(projektId: string, renderId: string): Promise<Render> {
    const { r } = await this.finde(projektId, renderId);
    if (r.status === "fertig" || r.status === "fehlgeschlagen" || (!r.videoId && !r.sessionId)) return r;
    this.heygen.brauchtSchluessel();
    const scheitert = (fehler: string) => this.aktualisiere(projektId, renderId, (x) => ({ ...x, status: "fehlgeschlagen", fehler }));
    try {
      let { videoId } = r;
      if (!videoId && r.sessionId) {
        const sitzung = await this.heygen.sitzung(r.sessionId);
        videoId = sitzung.videoId;
        if (!videoId) {
          if (sitzung.status === "failed") return await scheitert("Der HeyGen Video Agent ist gescheitert.");
          if (sitzung.status === "waiting_for_input") return await scheitert("Der HeyGen Video Agent wartet auf eine Rückfrage. Öffne die Sitzung in deinem HeyGen-Konto.");
          return r;
        }
        const gefunden = videoId;
        await this.aktualisiere(projektId, renderId, (x) => ({ ...x, videoId: gefunden, status: "laeuft" }));
      }
      if (!videoId) return r;
      const v = await this.heygen.video(videoId);
      if (v.status === "failed") return await scheitert(`HeyGen meldet: ${v.fehler}`);
      if (v.status !== "completed") return (await this.finde(projektId, renderId)).r;

      const quelle = (r.format === "linkedin" && v.eingebranntUrl) || v.videoUrl;
      if (!quelle) throw new HeygenOhneAntwort("HeyGen meldet das Video als fertig, liefert aber keine Datei. Frage den Status später erneut ab.");
      const video = `video-${renderId}.mp4`;
      await this.heygen.ladeDatei(quelle, this.speicher.medienpfad(projektId, video));
      const untertitel = v.untertitelUrl ? `untertitel-${renderId}.srt` : null;
      if (untertitel && v.untertitelUrl) await this.heygen.ladeDatei(v.untertitelUrl, this.speicher.medienpfad(projektId, untertitel));
      return await this.aktualisiere(projektId, renderId, (x) => ({ ...x, status: "fertig", fehler: null, dauerEcht: v.dauer, dateien: { video, untertitel } }));
    } catch (e) {
      throw alsAppFehler(e);
    }
  }

  private async finde(projektId: string, renderId: string): Promise<{ p: Projekt; r: Render }> {
    const p = await this.speicher.lade(projektId);
    const r = p.renders.find((x) => x.id === renderId);
    if (!r) throw nichtGefunden("Der Render");
    return { p, r };
  }

  private async aktualisiere(projektId: string, renderId: string, fn: (r: Render) => Render): Promise<Render> {
    const p = await this.speicher.aendere(projektId, (stand) => ({ ...stand, renders: stand.renders.map((r) => (r.id === renderId ? fn(r) : r)) }));
    const r = p.renders.find((x) => x.id === renderId);
    if (!r) throw nichtGefunden("Der Render");
    return r;
  }
}
