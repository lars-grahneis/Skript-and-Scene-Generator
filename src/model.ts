import { z } from "zod";
z.config({ jitless: true });
const text = z.string(),
  flag = z.boolean(),
  id = text.min(1),
  value = z.number().nonnegative().nullable();
export const format = z.enum(["youtube", "linkedin"]);
export type Format = z.infer<typeof format>;
export const topic = z.object({
  titel: text.trim().min(1).max(200),
  zielgruppe: text,
  lernziel: text,
  sprache: z.enum(["de", "en"]),
  notizen: text,
  zielminuten: z.number().min(4).max(8),
});
export const source = z.object({
  titel: text,
  art: z.enum(["leitlinie", "artikel", "buch", "web", "sonstige"]),
  registernummer: text,
  stand: text,
  url: z.union([z.literal(""), z.httpUrl().regex(/^https?:\/\//i)]),
});
export const section = z.object({
  typ: z.enum([
    "lernziel",
    "einstieg",
    "kernkonzept",
    "klinikbezug",
    "fehler",
    "abruffrage",
    "fazit",
  ]),
  text,
});
export const claim = z.object({ text, quellenIds: z.array(id) });
export const scene = z.object({
  art: z.enum(["avatar", "bild"]),
  sprechtext: text,
  regie: text,
  bildidee: text,
  einblendung: text,
  standdauer: z.number().min(1).max(300),
});
export const picture = z.object({
  datei: text.regex(/^[a-zA-Z0-9_-]+\.(png|jpe?g)$/),
  herkunft: z.enum(["schema", "histologie", "foto", "sonstige"]),
  kiErzeugt: flag,
  quelle: text,
  anonymisiert: flag,
  rechteGeklaert: flag,
});
const version = z.object({
  szenen: z.array(scene.extend({ id, bild: picture.nullable() })),
});
export const route = z.enum(["studio", "agent"]);
const render = z.object({
  id: z.uuid(),
  format,
  weg: route,
  status: z.enum(["gesendet", "laeuft", "fertig", "fehlgeschlagen", "unklar"]),
  idempotencyKey: id,
  sessionId: id.nullable(),
  videoId: id.nullable(),
  gestartetAm: z.iso.datetime(),
  dauerGeschaetzt: z.number(),
  dauerEcht: value,
  kostenGeschaetztUsd: value,
  fehler: text.nullable(),
  dateien: z.object({
    video: text.regex(/^[\w-]+\.mp4$/).nullable(),
    untertitel: text.regex(/^[\w-]+\.srt$/).nullable(),
  }),
});
export type Render = z.infer<typeof render>;
export const project = z
  .object({
    schemaVersion: z.literal(1),
    id: text.regex(/^[a-z0-9-]+$/),
    revision: z.int().positive(),
    erstelltAm: z.iso.datetime(),
    aktualisiertAm: z.iso.datetime(),
    thema: topic,
    quellen: z.array(source.extend({ id, geprueft: flag })),
    skript: z.object({ abschnitte: z.array(section.extend({ id })) }),
    aussagen: z.array(claim.extend({ id, geprueft: flag })),
    fassungen: z.object({ youtube: version, linkedin: version }),
    pruefung: z.object({ keinPatientenbezug: flag, wortlautGelesen: flag }),
    heygen: z.object({ avatarId: text, stimmeId: text }),
    renders: z.array(render),
    lernlog: z.array(
      z.object({
        id,
        datum: id,
        format,
        kostenUsd: value,
        dauerGeschaetzt: value,
        dauerEcht: value,
        zuschauerbindungProzent: z.number().min(0).max(100).nullable(),
        erkenntnis: text.trim().min(1),
      }),
    ),
  })
  .refine((p) =>
    [
      p.quellen,
      p.skript.abschnitte,
      p.aussagen,
      p.fassungen.youtube.szenen,
      p.fassungen.linkedin.szenen,
      p.lernlog,
      p.renders,
    ].every((list) => new Set(list.map((x) => x.id)).size === list.length),
  );
export type Project = z.infer<typeof project>;
export type Scene = Project["fassungen"][Format]["szenen"][number];
export function create(thema: unknown): Project {
  const now = new Date().toISOString();
  return project.parse({
    schemaVersion: 1,
    id: crypto.randomUUID(),
    revision: 1,
    erstelltAm: now,
    aktualisiertAm: now,
    thema: {
      zielgruppe: "Medizinstudierende",
      lernziel: "",
      sprache: "de",
      notizen: "",
      zielminuten: 6,
      ...topic.partial().parse(thema),
    },
    quellen: [],
    skript: { abschnitte: [] },
    aussagen: [],
    fassungen: { youtube: { szenen: [] }, linkedin: { szenen: [] } },
    pruefung: { keinPatientenbezug: false, wortlautGelesen: false },
    heygen: { avatarId: "", stimmeId: "" },
    renders: [],
    lernlog: [],
  });
}
export function seconds(s: Scene, language: string) {
  const words = s.sprechtext.match(/\S+/g)?.length || 0;
  return words
    ? Math.max(2, Math.round((words / (language === "de" ? 130 : 150)) * 60))
    : s.art === "bild"
      ? s.standdauer
      : 0;
}
export function split(text: string) {
  const breaks = [...text.matchAll(/\s+/gu)].filter(
    (m) => m.index > 0 && m.index + m[0].length < text.length,
  );
  const sentences = breaks.filter((m) =>
    /[.!?…][“”»"']?$/.test(text.slice(0, m.index)),
  );
  const distance = (m: RegExpExecArray) =>
    Math.abs(m.index + m[0].length / 2 - text.length / 2);
  const middle = (sentences.length ? sentences : breaks).sort(
    (a, b) => distance(a) - distance(b),
  )[0];
  return middle
    ? [text.slice(0, middle.index), text.slice(middle.index + middle[0].length)]
    : null;
}
export const clock = (n: number) =>
  [Math.floor(n / 60), Math.floor(n % 60)]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
export const blocked = (b: Scene["bild"]) =>
  b?.herkunft === "histologie" && b.kiErzeugt;
export function invalidate(old: Project, p: Project) {
  for (const a of p.aussagen) {
    const previous = old.aussagen.find((x) => x.id === a.id);
    if (
      !previous ||
      a.text !== previous.text ||
      JSON.stringify(a.quellenIds) !== JSON.stringify(previous.quellenIds)
    )
      a.geprueft = false;
  }
  for (const q of p.quellen) {
    const before = old.quellen.find((x) => x.id === q.id);
    if (
      !before ||
      q.titel !== before.titel ||
      q.registernummer !== before.registernummer ||
      q.stand !== before.stand ||
      q.url !== before.url
    )
      q.geprueft = false;
  }
  for (const f of format.options) {
    const signature = (x: Project) =>
      JSON.stringify(
        x.fassungen[f].szenen.map((s) => [s.id, s.sprechtext, s.einblendung]),
      );
    if (signature(old) !== signature(p)) p.pruefung.wortlautGelesen = false;
    for (const s of p.fassungen[f].szenen) {
      const b = s.bild;
      if (
        b &&
        format.options.some((k) =>
          old.fassungen[k].szenen.some(
            (x) => x.bild?.datei === b.datei && blocked(x.bild),
          ),
        )
      ) {
        b.herkunft = "histologie";
        b.kiErzeugt = true;
      }
    }
  }
  return p;
}
export function review(p: Project, f: Format) {
  const offen: { code: string; text: string; bezug: string | null }[] = [];
  function add(code: string, text: string, bezug: string | null = null) {
    offen.push({ code, text, bezug });
  }
  const scenes = p.fassungen[f].szenen;
  if (!scenes.length) add("keine_szenen", "Szenen hinzufügen");
  p.aussagen.forEach((a, i) => {
    if (!p.quellen.some((q) => a.quellenIds.includes(q.id)))
      add("aussage_ohne_beleg", `Aussage ${i + 1} belegen`, a.id);
    if (!a.geprueft) add("aussage_ungeprueft", `Aussage ${i + 1} prüfen`, a.id);
  });
  if (!p.pruefung.keinPatientenbezug)
    add("patientenbezug_offen", "Patientenbezug ausschließen");
  if (!p.pruefung.wortlautGelesen) add("wortlaut_offen", "Wortlaut lesen");
  scenes.forEach(({ id, bild: b, art }, i) => {
    const note = (code: string, msg: string) =>
      add(code, `Szene ${i + 1} · ${msg}`, id);
    if (!b && art === "bild") note("bild_fehlt", "Bild hinzufügen");
    if (!b) return;
    if (blocked(b))
      note("ki_histologie", "KI-Histologie ersetzen oder entfernen");
    if (b.herkunft === "histologie" && (!b.quelle.trim() || !b.anonymisiert))
      note("histologie_nachweis", "Quelle und Anonymisierung prüfen");
    if (!b.rechteGeklaert) note("bildrechte_offen", "Bildrechte klären");
  });
  return { freigegeben: !offen.length, offen };
}
