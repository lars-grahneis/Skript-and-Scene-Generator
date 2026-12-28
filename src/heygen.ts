import { join } from "node:path";
import { readFileSync } from "node:fs";
import {
  format,
  route,
  seconds,
  type Project,
  type Format,
  type Render,
} from "./model";
import {
  env,
  fail,
  secret,
  redact,
  Problem,
  folder,
  current,
  atomic,
  read,
  save,
  missing,
} from "./store";
import { prompt, limit } from "./publish";
const base = env.HEYGEN_BASE_URL || "https://api.heygen.com";
function key() {
  if (!secret)
    fail(503, "heygen_schluessel_fehlt", "HeyGen-Schlüssel in .env ergänzen.");
}
async function request(path: string, body?: FormData | string, idem?: string) {
  key();
  const response = await fetch(base + "/v3/" + path, {
    method: body ? "POST" : "GET",
    body,
    headers: {
      "X-Api-Key": secret,
      ...(typeof body === "string"
        ? { "Content-Type": "application/json" }
        : {}),
      ...(idem ? { "Idempotency-Key": idem } : {}),
    },
    redirect: "error",
    signal: AbortSignal.timeout(90000),
  });
  const raw = redact(await response.text());
  if (!response.ok) {
    const messages: Record<number, string> = {
      401: "HeyGen-Schlüssel ungültig.",
      402: "Guthaben reicht nicht.",
      429: "Zu viele Anfragen. Bitte später versuchen.",
    };
    let reason = "Anfrage abgelehnt.";
    try {
      reason = JSON.parse(raw).error?.message || reason;
    } catch {
      reason = response.statusText;
    }
    fail(
      response.status,
      "heygen_fehler",
      messages[response.status] || "HeyGen meldet " + reason,
    );
  }
  return JSON.parse(raw);
}
async function pages(path: string) {
  const items: Record<string, string>[] = [];
  const tokens = new Set<string>();
  let token = "";
  do {
    const page = await request(
      path + (token ? "&token=" + encodeURIComponent(token) : ""),
    );
    items.push(...page.data);
    token = page.has_more ? page.next_token : "";
    if (tokens.has(token))
      fail(502, "heygen_fehler", "Seitennummer wiederholt sich.");
    tokens.add(token);
  } while (token);
  return items;
}
export async function avatars() {
  return (await pages("avatars/looks?ownership=private&limit=50"))
    .filter((x) => x.status === "completed")
    .map((x) => ({
      id: x.id,
      name: x.name,
      art: x.avatar_type,
      vorschaubild: x.preview_image_url ?? null,
      standardstimme: x.default_voice_id ?? null,
    }));
}
export async function voices(lang: string) {
  const path = "models/audio/voices?type=";
  async function get(eigene: boolean) {
    return (
      await pages(
        path +
          (eigene
            ? "private&limit=100"
            : "public&language=" + lang + "&limit=50"),
      )
    )
      .filter((x) => x.status === "ACTIVE" && (eigene || x.language === lang))
      .map((x) => ({
        id: x.voice_id,
        name: x.name,
        sprache: x.language,
        modus: x.mode,
        eigene,
      }));
  }
  return [...(await get(true)), ...(await get(false))];
}
function payload(
  p: Project,
  f: Format,
  way: Render["weg"],
  professional: boolean,
) {
  const { avatarId: avatar_id, stimmeId: voice_id } = p.heygen;
  if (!avatar_id.trim() || !voice_id.trim())
    fail(422, "avatar_fehlt", "Avatar und Stimme auswählen.");
  const wide = f === "youtube";
  if (way === "agent")
    return {
      prompt: prompt(p, f),
      mode: "generate",
      avatar_id,
      voice_id,
      orientation: wide ? "landscape" : "portrait",
    };
  const list = p.fassungen[f].szenen;
  if (
    list.length > 50 ||
    list.some(
      (s) =>
        s.sprechtext.length > 5000 ||
        (s.art === "avatar" && !s.sprechtext.trim()),
    )
  )
    limit();
  const voice_settings = {
    engine_settings: {
      engine_type: "heygen_voice",
      ...(professional ? {} : { model: "heygen-voice-1" }),
    },
  };
  return {
    type: "studio",
    title: p.thema.titel,
    aspect_ratio: wide ? "16:9" : "9:16",
    resolution: "1080p",
    caption: { file_format: "srt", ...(wide ? {} : { style: "default" }) },
    scenes: list.map((s) => {
      const spoken = { script: s.sprechtext, voice_id, voice_settings };
      return s.art === "avatar"
        ? {
            type: "avatar_video",
            input: { type: "avatar", avatar_id, ...spoken },
          }
        : {
            type: "image",
            source: { type: "asset_id", asset_id: "lokal:" + s.bild?.datei },
            ...(s.sprechtext.trim() ? spoken : { duration: s.standdauer }),
          };
    }),
  };
}
const confirmations = new Map<
  string,
  { digest: string; professional: boolean }
>();
const active = new Set<string>();
const snapshot = (p: Project, r: Render) =>
  join(folder(p.id), r.id + ".request");
export async function prepare(
  p: Project,
  input: Record<string, unknown>,
  send: boolean,
) {
  key();
  const f = format.default("youtube").parse(input.format),
    weg = route.parse(input.weg);
  const token = String(input.bestaetigung);
  const expected = confirmations.get(token);
  function conflict(): never {
    return fail(
      409,
      "bestaetigung_ungueltig",
      "Bitte neue Vorschau laden und prüfen.",
    );
  }
  if (send) {
    if (!expected) conflict();
    confirmations.delete(token);
  }
  // Rebuild with the preview's voice settings before making any network request.
  const professional =
    expected?.professional ??
    (weg === "studio" &&
      !!p.heygen.stimmeId.trim() &&
      !!p.heygen.avatarId.trim() &&
      (await voices(p.thema.sprache)).find((v) => v.id === p.heygen.stimmeId)
        ?.modus === "professional");
  let anfrage;
  try {
    anfrage = payload(p, f, weg, professional);
  } catch (error) {
    if (send) conflict();
    throw error;
  }
  current(p);
  const sekunden = p.fassungen[f].szenen.reduce(
    (sum, s) => sum + seconds(s, p.thema.sprache),
    0,
  );
  const price = env.HEYGEN_USD_PER_MINUTE?.trim();
  const kostenUsd =
    price && Number.isFinite(+price) && +price >= 0
      ? (sekunden / 60) * Number(price)
      : null;
  const digest = JSON.stringify([p.id, f, weg, anfrage, sekunden, kostenUsd]);
  if (!send) {
    const bestaetigung = crypto.randomUUID();
    confirmations.set(bestaetigung, { digest, professional });
    return { anfrage, sekunden, kostenUsd, bestaetigung };
  }
  if (expected?.digest !== digest) conflict();
  if (anfrage.scenes)
    for (const s of anfrage.scenes) {
      if (!("source" in s)) continue;
      const file = s.source.asset_id.slice(6);
      const form = new FormData();
      form.append(
        "file",
        new Blob([new Uint8Array(readFileSync(join(folder(p.id), file)))], {
          type: file.endsWith(".png") ? "image/png" : "image/jpeg",
        }),
        file,
      );
      s.source.asset_id = (await request("assets", form)).data.asset_id;
    }
  current(p);
  const r: Render = {
    id: crypto.randomUUID(),
    format: f,
    weg,
    status: "gesendet",
    idempotencyKey: crypto.randomUUID(),
    sessionId: null,
    videoId: null,
    gestartetAm: new Date().toISOString(),
    dauerGeschaetzt: sekunden,
    dauerEcht: null,
    kostenGeschaetztUsd: kostenUsd,
    fehler: null,
    dateien: { video: null, untertitel: null },
  };
  atomic(snapshot(p, r), JSON.stringify(anfrage));
  p.renders.push(r);
  save(p);
  return dispatch(p, r);
}
function update(p: Project, r: Render) {
  const latest = read(p.id);
  const old = latest.renders.find((x) => x.id === r.id) ?? missing();
  Object.assign(old, r);
  save(latest);
  return old;
}
async function dispatch(p: Project, r: Render) {
  const body = readFileSync(snapshot(p, r), "utf8");
  active.add(r.id);
  try {
    const { data } = await request(
      r.weg === "studio" ? "videos" : "video-agents",
      body,
      r.idempotencyKey,
    );
    r.sessionId = data.session_id ?? null;
    r.videoId = data.video_id ?? null;
    if (!r.sessionId && !r.videoId) throw new Error("Missing id");
    r.fehler = null;
    r.status = "laeuft";
  } catch (error) {
    const rejected = error instanceof Problem && error.status !== 409;
    r.status = rejected ? "fehlgeschlagen" : "unklar";
    r.fehler = rejected
      ? error.message
      : "Antwort unklar. Vor Wiederholung HeyGen prüfen.";
  } finally {
    active.delete(r.id);
  }
  return update(p, r);
}
export function recover(p: Project) {
  let changed = false;
  for (const r of p.renders)
    if (r.status === "gesendet" && !active.has(r.id)) {
      r.status = "unklar";
      changed = true;
    }
  if (changed) save(p);
}
async function download(p: Project, url: string, file: string) {
  const target = new URL(url);
  if (target.protocol !== "https:" && target.origin !== new URL(base).origin)
    fail();
  const res = await fetch(target, { signal: AbortSignal.timeout(180000) });
  if (!res.ok)
    fail(502, "download", "Download fehlgeschlagen. Status erneut abrufen.");
  const bytes = Buffer.from(await res.arrayBuffer());
  read(p.id);
  atomic(join(folder(p.id), file), bytes);
  return file;
}

export async function refresh(p: Project, id: string, retry: boolean) {
  const r = p.renders.find((x) => x.id === id) ?? missing();
  if (retry) {
    if (
      r.status !== "unklar" ||
      active.has(id) ||
      Date.now() - Date.parse(r.gestartetAm) >= 86400000
    )
      fail(
        409,
        "nicht_erlaubt",
        "Wiederholung nur bei unklarem Status innerhalb von 24 Stunden.",
      );
    key();
    r.status = "gesendet";
    save(p);
    return dispatch(p, r);
  }
  if (r.status !== "laeuft" || active.has(id)) return r;
  active.add(id);
  try {
    const path = r.videoId
      ? "videos/" + encodeURIComponent(r.videoId)
      : "video-agents/" + encodeURIComponent(String(r.sessionId));
    const { data } = await request(path).catch((error) => {
      if (error instanceof Problem && error.code === "heygen_fehler")
        return { data: { status: "failed", failure_message: error.message } };
      throw error;
    });
    if (["failed", "waiting_for_input"].includes(data.status)) {
      r.status = "fehlgeschlagen";
      r.fehler =
        data.failure_message ||
        data.failure_code ||
        "HeyGen benötigt Eingaben.";
    } else if (!r.videoId) {
      r.videoId = data.video_id ?? null;
    } else if (data.status === "completed") {
      r.dateien.video = await download(
        p,
        (r.format === "linkedin" && data.captioned_video_url) || data.video_url,
        id + ".mp4",
      );
      if (data.subtitle_url)
        r.dateien.untertitel = await download(
          p,
          data.subtitle_url,
          id + ".srt",
        );
      r.status = "fertig";
      r.dauerEcht = data.duration ?? null;
    } else return r;
    return update(p, r);
  } finally {
    active.delete(id);
  }
}
