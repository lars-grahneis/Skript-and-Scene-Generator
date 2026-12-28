import { createReadStream, existsSync, readdirSync } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, relative, sep } from "node:path";
import { AppFehler, nichtGefunden, ungueltig } from "../shared/fehler.ts";
import { heygenPrompt } from "../shared/heygen-prompt.ts";
import { kiPrompt } from "../shared/ki-prompt.ts";
import { leseEingefuegt, type KiAntwort } from "../shared/ki-schema.ts";
import { pruefeAuftrag, uebernehmeKi, type KiAuftrag } from "../shared/ki-uebernahme.ts";
import { bauePaket, paketDateien } from "../shared/paket.ts";
import { pruefe } from "../shared/pruefung.ts";
import { neuesThema, pruefeProjekt } from "../shared/schema.ts";
import { AUFGABEN, FORMATE, MOTOREN, SPRACHEN, WEGE, type Aufgabe, type Format, type Projekt } from "../shared/typen.ts";
import { zip } from "../shared/zip.ts";
import { HeygenKlient, alsAppFehler } from "./heygen.ts";
import { BILD_GRENZE, SICHERHEITSKOPF, bildart, hatInhalt, inhaltstyp, leseJson, leseKoerper, sendeJson } from "./http.ts";
import { frageKi } from "./ki.ts";
import { ohneSchluessel, type Konfiguration } from "./konfiguration.ts";
import { programmStatus } from "./programm.ts";
import { Renderdienst } from "./render.ts";
import { Speicher, neueId } from "./speicher.ts";

const TYPEN: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".woff2": "font/woff2", ".mp4": "video/mp4", ".srt": "text/plain; charset=utf-8",
};

type Kontext = { req: IncomingMessage; res: ServerResponse; id: string; teil: string; suche: URLSearchParams };
type Handler = (k: Kontext) => Promise<void> | void;
type Route = { methode: string; muster: RegExp; tut: Handler };

/** "/projekte/:id/renders/:teil/wiederholen" → Muster mit benannten Gruppen. */
const route = (methode: string, pfad: string, tut: Handler): Route => ({
  methode, tut, muster: new RegExp(`^/api${pfad.replace(".", "\\.").replace(/:(\w+)/g, "(?<$1>[^/]+)")}$`),
});

function eines<const T extends readonly string[]>(werte: T, wert: unknown, name: string, standard?: T[number]): T[number] {
  if ((wert === undefined || wert === null) && standard !== undefined) return standard;
  if (typeof wert === "string" && werte.includes(wert)) return wert;
  throw ungueltig(`${name}: erlaubt sind ${werte.join(", ")}.`);
}
const formatAus = (wert: unknown) => eines(FORMATE, wert, "format", "youtube");

function auftragAus(q: { aufgabe?: unknown; format?: unknown; szeneId?: unknown }): KiAuftrag {
  return { aufgabe: eines(AUFGABEN, q.aufgabe, "aufgabe"), format: formatAus(q.format), szeneId: typeof q.szeneId === "string" ? q.szeneId : null };
}

function verlangeFreigabe(p: Projekt, format: Format): void {
  const { offen } = pruefe(p, format);
  if (offen.length > 0)
    throw new AppFehler(409, "pruefung_offen", `Die fachliche Prüfung ist noch offen (${offen.length === 1 ? "ein Punkt" : `${offen.length} Punkte`}). Schließe sie im Bereich Prüfung ab.`);
}

/** Liest einen Byte-Bereich wie „bytes=0-99“ oder „bytes=-500“. */
function bereich(kopf: string | undefined, groesse: number): { start: number; ende: number } | "ungueltig" | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(kopf ?? "");
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, groesse - Number(m[2]));
  const ende = m[1] && m[2] ? Math.min(Number(m[2]), groesse - 1) : groesse - 1;
  return start > ende || start >= groesse ? "ungueltig" : { start, ende };
}

function statischeDateien(ordner: string): Map<string, string> {
  const dateien = new Map<string, string>();
  if (!existsSync(ordner)) return dateien;
  for (const e of readdirSync(ordner, { withFileTypes: true, recursive: true })) {
    if (!e.isFile()) continue;
    const pfad = join(e.parentPath, e.name);
    dateien.set(`/${relative(ordner, pfad).split(sep).join("/")}`, pfad);
  }
  return dateien;
}

export async function baueApp(k: Konfiguration, webordner: string): Promise<Server> {
  const speicher = new Speicher(k.datenordner);
  await speicher.bereit();
  const heygen = new HeygenKlient(k);
  const renderdienst = new Renderdienst(k, speicher, heygen);
  await renderdienst.nachNeustart();
  const kiLaeuft = new Set<string>();
  const web = statischeDateien(webordner);

  const freigegeben = async (id: string, format: Format) => {
    const p = await speicher.lade(id);
    verlangeFreigabe(p, format);
    return p;
  };
  const baueEin = (id: string, auftrag: KiAuftrag, antwort: KiAntwort[Aufgabe]) => speicher.aendere(id, (p) => uebernehmeKi(p, auftrag, antwort, neueId));

  async function sendeDatei({ req, res }: Pick<Kontext, "req" | "res">, pfad: string, kopf: Record<string, string>) {
    const info = await stat(pfad).catch(() => null);
    if (!info?.isFile()) throw nichtGefunden("Die Datei");
    const alle = { ...kopf, "Content-Type": TYPEN[extname(pfad).toLowerCase()] ?? "application/octet-stream", "Accept-Ranges": "bytes" };
    const b = bereich(req.headers.range, info.size);
    if (b === "ungueltig") {
      res.writeHead(416, { "Content-Range": `bytes */${info.size}` });
      return void res.end();
    }
    if (b) res.writeHead(206, { ...alle, "Content-Length": b.ende - b.start + 1, "Content-Range": `bytes ${b.start}-${b.ende}/${info.size}` });
    else res.writeHead(200, { ...alle, "Content-Length": info.size });
    if (req.method === "HEAD") return void res.end();
    const strom = createReadStream(pfad, b ? { start: b.start, end: b.ende } : {});
    strom.on("error", () => res.destroy());
    res.on("close", () => strom.destroy());
    strom.pipe(res);
  }

  const routen: Route[] = [
    route("GET", "/health", ({ res }) => sendeJson(res, 200, { ok: true, name: "avatorium" })),
    route("GET", "/status", async ({ res }) => sendeJson(res, 200, { ...(await programmStatus(k)), heygen: { schluesselVorhanden: k.heygenSchluessel !== "" } })),

    route("GET", "/projekte", async ({ res }) => sendeJson(res, 200, await speicher.liste())),
    route("POST", "/projekte", async ({ req, res }) => sendeJson(res, 201, await speicher.anlegen(neuesThema((await leseJson(req))["thema"])))),
    route("GET", "/projekte/:id", async ({ res, id }) => sendeJson(res, 200, await speicher.lade(id))),
    route("PUT", "/projekte/:id", async ({ req, res, id }) => {
      const eingabe = await leseJson(req);
      const neu = await speicher.aendere(id, (stand) => {
        const p = pruefeProjekt({ ...eingabe, id: stand.id, erstelltAm: stand.erstelltAm, aktualisiertAm: stand.aktualisiertAm, renders: stand.renders });
        if (p.revision !== stand.revision) throw new AppFehler(409, "veraltet", "Das Projekt wurde inzwischen an anderer Stelle geändert. Dein Stand wurde nicht gespeichert.");
        return p;
      });
      sendeJson(res, 200, neu);
    }),
    route("DELETE", "/projekte/:id", async ({ res, id }) => {
      await speicher.loesche(id);
      res.writeHead(204).end();
    }),

    route("POST", "/projekte/:id/ki", async ({ req, res, id }) => {
      const eingabe = await leseJson(req);
      const motor = eines(MOTOREN, eingabe["motor"], "motor");
      const auftrag = auftragAus(eingabe);
      const { prompt, schema } = kiPrompt(await speicher.lade(id), auftrag);
      if (kiLaeuft.has(id)) throw new AppFehler(409, "ki_laeuft", "Für dieses Projekt läuft bereits ein KI-Auftrag. Warte, bis er fertig ist.");
      kiLaeuft.add(id);
      try {
        const antwort = await frageKi(k, motor, auftrag.aufgabe, prompt, schema);
        sendeJson(res, 200, await baueEin(id, auftrag, antwort));
      } finally {
        kiLaeuft.delete(id);
      }
    }),
    route("GET", "/projekte/:id/ki/prompt", async ({ res, id, suche }) => {
      sendeJson(res, 200, kiPrompt(await speicher.lade(id), auftragAus(Object.fromEntries(suche))));
    }),
    route("POST", "/projekte/:id/ki/einfuegen", async ({ req, res, id }) => {
      const eingabe = await leseJson(req);
      const auftrag = auftragAus(eingabe);
      if (typeof eingabe["antwort"] !== "string") throw ungueltig("antwort: Text erwartet.");
      pruefeAuftrag(await speicher.lade(id), auftrag);
      sendeJson(res, 200, await baueEin(id, auftrag, leseEingefuegt(auftrag.aufgabe, eingabe["antwort"])));
    }),

    route("GET", "/projekte/:id/pruefung", async ({ res, id, suche }) => sendeJson(res, 200, pruefe(await speicher.lade(id), formatAus(suche.get("format"))))),

    route("POST", "/projekte/:id/bilder", async ({ req, res, id, suche }) => {
      const format = formatAus(suche.get("format"));
      const szeneId = suche.get("szeneId");
      const mitSzene = (p: Projekt) => {
        if (!p.fassungen[format].szenen.some((s) => s.id === szeneId)) throw nichtGefunden("Die Szene");
        return p;
      };
      mitSzene(await speicher.lade(id));
      const falsch = () => new AppFehler(415, "falscher_typ", "Erlaubt sind nur Bilder im Format PNG oder JPEG.");
      const typ = inhaltstyp(req);
      if (typ !== "image/png" && typ !== "image/jpeg") throw falsch();
      const inhalt = await leseKoerper(req, BILD_GRENZE);
      const art = bildart(inhalt);
      if (!art || art !== (typ === "image/png" ? "png" : "jpg")) throw falsch();
      const neu = await speicher.aendere(id, async (p) => {
        mitSzene(p);
        const bild = { datei: await speicher.legeBildAb(id, inhalt, art), herkunft: "sonstige" as const, kiErzeugt: false, quelle: "", anonymisiert: false, rechteGeklaert: false };
        return { ...p, fassungen: { ...p.fassungen, [format]: { szenen: p.fassungen[format].szenen.map((s) => (s.id === szeneId ? { ...s, bild } : s)) } } };
      });
      sendeJson(res, 200, neu);
    }),
    route("GET", "/projekte/:id/medien/:teil", async (kontext) => {
      const { id, teil } = kontext;
      await sendeDatei(kontext, speicher.medienpfad(id, teil), { "Cache-Control": "private, no-cache" });
    }),

    route("GET", "/heygen/avatare", async ({ res }) => {
      heygen.brauchtSchluessel();
      sendeJson(res, 200, await heygen.avatare());
    }),
    route("GET", "/heygen/stimmen", async ({ res, suche }) => {
      const sprache = eines(SPRACHEN, suche.get("sprache"), "sprache", "de");
      heygen.brauchtSchluessel();
      sendeJson(res, 200, await heygen.stimmen(sprache));
    }),
    route("GET", "/projekte/:id/heygen/prompt", async ({ res, id, suche }) => {
      const format = formatAus(suche.get("format"));
      sendeJson(res, 200, { prompt: heygenPrompt(await freigegeben(id, format), format) });
    }),
    route("POST", "/projekte/:id/heygen/vorschau", async ({ req, res, id }) => {
      const e = await leseJson(req);
      const format = formatAus(e["format"]);
      const weg = eines(WEGE, e["weg"], "weg", "studio");
      sendeJson(res, 200, await renderdienst.vorschau(await freigegeben(id, format), format, weg));
    }),
    route("POST", "/projekte/:id/heygen/render", async ({ req, res, id }) => {
      const e = await leseJson(req);
      const format = formatAus(e["format"]);
      const weg = eines(WEGE, e["weg"], "weg", "studio");
      await freigegeben(id, format);
      const bestaetigung = typeof e["bestaetigung"] === "string" ? e["bestaetigung"] : "";
      sendeJson(res, 202, await renderdienst.starte(id, format, weg, bestaetigung, (p) => verlangeFreigabe(p, format)));
    }),
    route("POST", "/projekte/:id/renders/:teil/wiederholen", async ({ res, id, teil }) => sendeJson(res, 200, await renderdienst.wiederhole(id, teil))),
    route("POST", "/projekte/:id/renders/:teil/aktualisieren", async ({ res, id, teil }) => sendeJson(res, 200, await renderdienst.frageAb(id, teil))),

    route("GET", "/projekte/:id/paket", async ({ res, id, suche }) => {
      const format = formatAus(suche.get("format"));
      sendeJson(res, 200, bauePaket(await freigegeben(id, format), format));
    }),
    route("GET", "/projekte/:id/paket.zip", async ({ res, id, suche }) => {
      const format = formatAus(suche.get("format"));
      const p = await freigegeben(id, format);
      const dateien: { name: string; inhalt: Uint8Array | string }[] = paketDateien(bauePaket(p, format), p.thema.sprache);
      const render = p.renders.filter((r) => r.format === format && r.status === "fertig").sort((a, b) => a.gestartetAm.localeCompare(b.gestartetAm)).at(-1);
      for (const [name, datei] of [["video.mp4", render?.dateien.video], ["untertitel.srt", render?.dateien.untertitel]] as const) {
        const inhalt = datei ? await speicher.leseMedium(id, datei) : null;
        if (inhalt) dateien.push({ name, inhalt });
      }
      const teile = zip(dateien);
      res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Length": teile.reduce((n, t) => n + t.length, 0),
        "Content-Disposition": `attachment; filename="avatorium-${format}.zip"`,
        "Cache-Control": "no-store",
      });
      for (const t of teile) res.write(t);
      res.end();
    }),
  ];

  const hosts = new Set([`127.0.0.1:${k.port}`, `localhost:${k.port}`, ...(k.port === 80 ? ["127.0.0.1", "localhost"] : [])]);

  async function bearbeite(req: IncomingMessage, res: ServerResponse): Promise<void> {
    for (const [name, wert] of Object.entries(SICHERHEITSKOPF)) res.setHeader(name, wert);
    if (!hosts.has((req.headers.host ?? "").toLowerCase())) throw new AppFehler(403, "verboten", "Diese Adresse ist nicht erlaubt. Öffne die App über 127.0.0.1 oder localhost.");

    const lesend = req.method === "GET" || req.method === "HEAD";
    if (!lesend) {
      const { origin } = req.headers;
      if ((origin !== undefined && ![...hosts].some((h) => origin === `http://${h}`)) || req.headers["sec-fetch-site"] === "cross-site")
        throw new AppFehler(403, "verboten", "Anfragen von anderen Webseiten sind nicht erlaubt.");
    }

    const { pathname, searchParams } = new URL(req.url ?? "/", "http://lokal");
    if (!pathname.startsWith("/api/") && pathname !== "/api") {
      if (!lesend) throw new AppFehler(405, "methode_nicht_erlaubt", "Diese Methode ist hier nicht erlaubt.");
      const datei = web.get(pathname === "/" ? "/index.html" : pathname);
      if (!datei) throw nichtGefunden("Die Seite");
      return sendeDatei({ req, res }, datei, { "Cache-Control": pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache" });
    }

    const passend = routen.filter((r) => r.muster.test(pathname));
    if (passend.length === 0) throw nichtGefunden("Die Schnittstelle");
    const treffer = passend.find((r) => r.methode === (req.method === "HEAD" ? "GET" : req.method));
    if (!treffer) throw new AppFehler(405, "methode_nicht_erlaubt", "Diese Methode ist hier nicht erlaubt.");

    if (!lesend && hatInhalt(req)) {
      const typ = inhaltstyp(req);
      const erlaubt = pathname.endsWith("/bilder") ? ["image/png", "image/jpeg"] : ["application/json"];
      if (!erlaubt.includes(typ)) throw new AppFehler(415, "falscher_typ", erlaubt.length === 2 ? "Erlaubt sind nur Bilder im Format PNG oder JPEG." : "Erlaubt ist nur application/json.");
    }

    const { id = "", teil = "" } = treffer.muster.exec(pathname)?.groups ?? {};
    // Kennungen und Dateinamen brauchen keine Prozentkodierung. Kodiertes passt auf kein Muster und wird nicht gefunden.
    await treffer.tut({ req, res, id, teil, suche: searchParams });
  }

  const server = createServer((req, res) => {
    bearbeite(req, res).catch((e: unknown) => {
      const fehler = alsAppFehler(e);
      const bekannt = fehler instanceof AppFehler ? fehler : new AppFehler(500, "intern", "In der App ist ein unerwarteter Fehler aufgetreten. Einzelheiten stehen im Terminal.");
      if (fehler !== bekannt) console.error(ohneSchluessel(e instanceof Error ? (e.stack ?? e.message) : String(e), k));
      if (res.headersSent) return void res.destroy();
      if (!req.complete) {
        // Rest lesen und verwerfen, sonst bricht die Verbindung ab, bevor die Absage ankommt.
        res.setHeader("Connection", "close");
        req.resume();
      }
      sendeJson(res, bekannt.status, { fehler: { code: bekannt.code, nachricht: ohneSchluessel(bekannt.message, k) } });
    });
  });
  return server;
}
