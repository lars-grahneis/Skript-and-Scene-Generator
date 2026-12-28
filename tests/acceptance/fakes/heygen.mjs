// Nachbildung der HeyGen-API nach docs/heygen-api.md. Kostet nichts und sendet nichts nach außen.
import { createServer } from "node:http";

export const TESTSCHLUESSEL = "hg-test-nur-nachbildung-4711";

export async function starteHeygen() {
  const zustand = {
    anfragen: [],
    videoFehler: null, // { status, code, message }
    verbindungAbbrechen: false,
    statusFolge: ["pending", "processing", "completed"],
    dauer: 61.4,
    eingebrannt: false,
    looks: [
      [
        { id: "look_eigen", name: "Mein Avatar", avatar_type: "digital_twin", preview_image_url: "https://example.org/a.jpg", default_voice_id: "voice_eigen", supported_api_engines: ["avatar_iv"], status: "completed" },
        { id: "look_unfertig", name: "In Arbeit", avatar_type: "digital_twin", default_voice_id: null, supported_api_engines: [], status: "processing" },
      ],
      [{ id: "look_zwei", name: "Zweiter Look", avatar_type: "photo_avatar", preview_image_url: null, default_voice_id: null, supported_api_engines: ["avatar_iv"], status: "completed" }],
    ],
    eigeneStimmen: [
      { voice_id: "voice_eigen", name: "Meine Stimme", language: "de", mode: "instant", status: "ACTIVE" },
      { voice_id: "voice_profi", name: "Profi-Klon", language: "de", mode: "professional", status: "ACTIVE" },
    ],
    videos: new Map(),
    antworten: new Map(),
  };
  let basis = "";
  let zaehler = 0;

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, basis);
    const teile = [];
    for await (const t of req) teile.push(t);
    const roh = Buffer.concat(teile);
    const istJson = (req.headers["content-type"] ?? "").includes("application/json");
    const inhalt = istJson && roh.length ? JSON.parse(roh.toString("utf8")) : null;
    const pfad = url.pathname;
    const json = (status, wert) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(wert));
    };
    const fehler = (status, code, message) => json(status, { error: { code, message, param: null, doc_url: null, request_id: "test" } });

    if (pfad.startsWith("/dateien/")) {
      const name = pfad.slice(9);
      res.writeHead(200, { "content-type": name.endsWith(".srt") ? "text/plain" : "video/mp4" });
      return res.end(name.endsWith(".srt") ? "1\n00:00:00,000 --> 00:00:02,000\nTest\n" : `VIDEO:${name}`);
    }

    const idem = req.headers["idempotency-key"] ?? null;
    zustand.anfragen.push({ methode: req.method, pfad, suche: Object.fromEntries(url.searchParams), inhalt, rohtext: istJson ? roh.toString("utf8") : null, groesse: roh.length, idem, typ: req.headers["content-type"] ?? "" });
    if (req.headers["x-api-key"] !== TESTSCHLUESSEL) return fehler(401, "unauthorized", "Invalid or expired API key.");

    if (req.method === "GET" && pfad === "/v3/avatars/looks") {
      const seite = Number(url.searchParams.get("token") ?? 0);
      const mehr = seite + 1 < zustand.looks.length;
      return json(200, { data: zustand.looks[seite], has_more: mehr, next_token: mehr ? String(seite + 1) : null });
    }
    if (req.method === "GET" && pfad === "/v3/models/audio/voices") {
      if (url.searchParams.get("type") === "public") {
        const sprache = url.searchParams.get("language") ?? "en";
        return json(200, { data: [{ voice_id: `voice_${sprache}`, name: `Öffentlich ${sprache}`, language: sprache, mode: "instant", status: "ACTIVE" }], has_more: false, next_token: null });
      }
      if (url.searchParams.has("language")) return fehler(400, "invalid_parameter", "Filters apply to type=public only.");
      return json(200, { data: zustand.eigeneStimmen, has_more: false, next_token: null });
    }
    if (req.method === "POST" && pfad === "/v3/assets") {
      if (!(req.headers["content-type"] ?? "").startsWith("multipart/form-data")) return fehler(400, "invalid_parameter", "multipart required");
      return json(200, { data: { asset_id: `asset_${++zaehler}`, url: `${basis}/dateien/a.png`, mime_type: "image/png", size_bytes: roh.length } });
    }
    if (req.method === "POST" && (pfad === "/v3/videos" || pfad === "/v3/video-agents")) {
      if (idem && zustand.antworten.has(idem)) return json(200, zustand.antworten.get(idem));
      if (zustand.videoFehler) return fehler(zustand.videoFehler.status, zustand.videoFehler.code, zustand.videoFehler.message);
      const id = `video_${++zaehler}`;
      zustand.videos.set(id, 0);
      const antwort = pfad === "/v3/videos" ? { data: { video_id: id, status: "pending" } } : { data: { session_id: `sitzung_${id}`, status: "thinking", video_id: null } };
      if (idem) zustand.antworten.set(idem, antwort);
      if (zustand.verbindungAbbrechen) return req.socket.destroy();
      return json(200, antwort);
    }
    if (req.method === "GET" && pfad.startsWith("/v3/video-agents/")) {
      return json(200, { data: { session_id: pfad.split("/").pop(), status: "generating", video_id: pfad.split("sitzung_")[1] } });
    }
    if (req.method === "GET" && pfad.startsWith("/v3/videos/")) {
      const id = pfad.split("/").pop();
      if (!zustand.videos.has(id)) return fehler(404, "video_not_found", "Video not found.");
      const stufe = zustand.videos.get(id);
      const status = zustand.statusFolge[Math.min(stufe, zustand.statusFolge.length - 1)];
      zustand.videos.set(id, stufe + 1);
      const daten = { id, video_id: id, status, title: "Test" };
      if (status === "completed") {
        Object.assign(daten, { video_url: `${basis}/dateien/rein.mp4`, subtitle_url: `${basis}/dateien/text.srt`, duration: zustand.dauer });
        if (zustand.eingebrannt) daten.captioned_video_url = `${basis}/dateien/eingebrannt.mp4`;
      }
      if (status === "failed") Object.assign(daten, { failure_code: "download_failed", failure_message: "Asset konnte nicht geladen werden" });
      return json(200, { data: daten });
    }
    return fehler(404, "not_found", `Nicht nachgebildet: ${req.method} ${pfad}`);
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  basis = `http://127.0.0.1:${server.address().port}`;
  const renderAnfragen = () => zustand.anfragen.filter((a) => a.methode === "POST" && ["/v3/videos", "/v3/video-agents"].includes(a.pfad));
  return { basis, zustand, renderAnfragen, stopp: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
