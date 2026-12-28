import express, { type ErrorRequestHandler } from "express";
import { mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import sharp from "sharp";
import {
  env,
  data,
  Problem,
  fail,
  missing,
  read,
  save,
  persist,
  folder,
  list,
  current,
  atomic,
  redact,
} from "./store";
import { project, format, review, create, topic } from "./model";
import { ai, status } from "./ai";
import { avatars, voices, prepare, refresh, recover } from "./heygen";
import { archive, packet, prompt } from "./publish";
const app = express();
const port = Number(env.AVATORIUM_PORT || 4317);
mkdirSync(data, { recursive: true, mode: 0o700 });
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  });
  const host = req.headers.host || "";
  if (!["127.0.0.1:" + port, "localhost:" + port].includes(host))
    fail(403, "verboten", "Nur lokaler Zugriff erlaubt.");
  if (!["GET", "HEAD"].includes(req.method)) {
    if (
      req.headers.origin !== undefined &&
      req.headers.origin !== "http://" + host
    )
      fail(403, "verboten", "Fremder Ursprung abgelehnt.");
    if (
      (req.headers["transfer-encoding"] ||
        Number(req.headers["content-length"]) > 0) &&
      !req.is(["application/json", "image/png", "image/jpeg"])
    )
      fail(415, "dateityp", "JSON, PNG oder JPEG verwenden.");
  }
  next();
});
app.use(express.json({ limit: "10mb" }));
app.get("/api/health", (_, res) => res.json({ ok: true, name: "avatorium" }));
app.get("/api/status", async (_, res) => res.json(await status()));
app.get("/api/heygen/avatare", async (_, res) => res.json(await avatars()));
app.get("/api/heygen/stimmen", async (req, res) =>
  res.json(
    await voices(topic.shape.sprache.default("de").parse(req.query.sprache)),
  ),
);
const root = "/api/projekte";
app.get(root, (_, res) => res.json(list()));
app.post(root, (req, res) =>
  res.status(201).json(persist(create(req.body?.thema))),
);
const path = "/api/projekte/:id";
app.get(path, (req, res) => {
  const p = read(String(req.params.id));
  recover(p);
  res.json(p);
});
app.put(path, (req, res) => {
  const { id, erstelltAm, renders } = read(String(req.params.id));
  res.json(save(project.parse({ ...req.body, id, erstelltAm, renders })));
});
app.delete(path, (req, res) => {
  const p = read(String(req.params.id));
  rmSync(folder(p.id), { recursive: true });
  res.status(204).end();
});
app.get(path + "/ki/prompt", async (req, res) =>
  res.json(await ai(read(String(req.params.id)), req.query, "prompt")),
);
app.post([path + "/ki", path + "/ki/einfuegen"], async (req, res) =>
  res.json(
    await ai(
      read(String(req.params.id)),
      req.body || {},
      req.path.endsWith("/ki") ? "run" : "insert",
    ),
  ),
);
app.post(
  path + "/bilder",
  express.raw({ type: ["image/png", "image/jpeg"], limit: "32mb" }),
  async (req, res) => {
    const p = read(String(req.params.id));
    const f = format.default("youtube").parse(req.query.format);
    const s =
      p.fassungen[f].szenen.find((x) => x.id === req.query.szeneId) ??
      missing();
    function bad(): never {
      return fail(415, "dateityp", "Gültiges PNG oder JPEG auswählen.");
    }
    if (!Buffer.isBuffer(req.body)) bad();
    const image = sharp(req.body, { limitInputPixels: 80000000 });
    const info = await image.metadata().catch(bad);
    if (
      !req.is("image/" + info.format) ||
      !["png", "jpeg"].includes(info.format)
    )
      bad();
    await image.resize(1, 1).toBuffer().catch(bad);
    current(p);
    const datei = crypto.randomUUID() + "." + info.format;
    atomic(join(folder(p.id), datei), req.body);
    s.bild = {
      datei,
      herkunft: "sonstige",
      kiErzeugt: false,
      quelle: "",
      anonymisiert: false,
      rechteGeklaert: false,
    };
    res.json(save(p));
  },
);
app.get(path + "/medien/:file", (req, res) => {
  const { file, id } = req.params as Record<string, string>;
  if (!/^[a-zA-Z0-9_-]+\.(png|jpe?g|mp4|srt)$/.test(file)) missing();
  const p = read(id);
  if (
    !format.options.some((f) =>
      p.fassungen[f].szenen.some((s) => s.bild?.datei === file),
    ) &&
    !p.renders.some((r) => Object.values(r.dateien).includes(file))
  )
    missing();
  res.sendFile(resolve(folder(id), file));
});
app.get(path + "/pruefung", (req, res) =>
  res.json(
    review(
      read(String(req.params.id)),
      format.default("youtube").parse(req.query.format),
    ),
  ),
);
app.post(path + "/renders/:rid/:action", async (req, res) => {
  const { id, rid, action } = req.params as Record<string, string>;
  if (!["aktualisieren", "wiederholen"].includes(action)) missing();
  const p = read(id);
  recover(p);
  res.json(await refresh(p, rid, action === "wiederholen"));
});
app.use(path, (req, res, next) => {
  const p = read(String(req.params.id));
  const get = req.method === "GET";
  const f = format
    .default("youtube")
    .parse(get ? req.query.format : req.body?.format);
  if (!review(p, f).freigegeben)
    fail(
      409,
      "pruefung_offen",
      "Erst alle offenen Punkte der Prüfung bearbeiten.",
    );
  res.locals.project = p;
  res.locals.format = f;
  next();
});
app.get(path + "/heygen/prompt", (_, res) =>
  res.json({ prompt: prompt(res.locals.project, res.locals.format) }),
);
app.post(
  [path + "/heygen/render", path + "/heygen/vorschau"],
  async (req, res) => {
    const send = req.path.endsWith("/render");
    const result = await prepare(res.locals.project, req.body || {}, send);
    res.status(send ? 202 : 200).json(result);
  },
);
app.get(path + "/paket", (_, res) =>
  res.json(packet(res.locals.project, res.locals.format)),
);
app.get(path + "/paket.zip", (_, res) =>
  res
    .attachment("avatorium.zip")
    .send(archive(res.locals.project, res.locals.format)),
);
app.use(express.static("dist/web"));
app.use(() => missing());
const handle: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  let problem = new Problem(
    500,
    "intern",
    "Vorgang fehlgeschlagen. Verbindung und Datenordner prüfen.",
  );
  if (error instanceof Problem) problem = error;
  else if (error instanceof z.ZodError || error.status === 400)
    problem = new Problem(
      400,
      "ungueltig",
      "Eingaben prüfen. Titel, Wertebereiche und Links beachten.",
    );
  else if (error.status === 413)
    problem = new Problem(
      413,
      "zu_gross",
      "Datei zu groß. Bilder maximal 32 MB.",
    );
  else if (error.status === 404)
    problem = new Problem(404, "nicht_gefunden", "Datei fehlt.");
  res
    .status(problem.status)
    .json({
      fehler: { code: problem.code, nachricht: redact(problem.message) },
    });
};
app.use(handle);
app.listen(port, "127.0.0.1", () =>
  console.log("Avatorium http://127.0.0.1:" + port),
);
