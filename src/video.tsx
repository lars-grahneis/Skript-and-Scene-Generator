import { useEffect, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { CopyText, Field, Formats, test } from "./controls";
import { api, demo, media, uid, type Editor } from "./editor";
import { review, type Project, type Render } from "./model";
import type { avatars, voices } from "./heygen";
type Props = { ed: Editor };
type Preview = {
  kostenUsd: number | null;
  sekunden: number;
  bestaetigung: string;
  anfrage: unknown;
};
const price = (v: number | null) =>
  v === null ? "Preis unbekannt" : v.toFixed(2) + " USD";
export function Video({ ed }: Props) {
  const { p, format, edit } = ed;
  const [way, choose] = useState<Render["weg"]>("studio");
  const [looks, setLooks] = useState<Awaited<ReturnType<typeof avatars>>>([]);
  const [sounds, setSounds] = useState<Awaited<ReturnType<typeof voices>>>([]);
  const [prompt, show] = useState("");
  const [preview, set] = useState<Preview>();
  const open = !review(p, format).freigegeben;
  const ready = !open && !demo && ed.state === "gespeichert";
  const query = "?format=" + format;
  const history = p.renders.filter((r) => r.format === format).reverse();
  const pending = history
    .filter((r) => ["laeuft", "gesendet"].includes(r.status))
    .map((r) => r.id)
    .join(",");
  useEffect(() => {
    let live = true;
    show("");
    if (ready)
      api<{ prompt: string }>(ed.path("/heygen/prompt" + query))
        .then((x) => {
          if (live) show(x.prompt);
        })
        .catch(ed.report);
    return () => {
      live = false;
    };
  }, [ready, query, ed, p.revision]);
  useEffect(() => {
    if (!pending || demo) return;
    const timer = setInterval(() => {
      if (ed.busy || ed.state !== "gespeichert") return;
      void ed.run(async () => {
        for (const id of pending.split(","))
          await api(ed.path("/renders/" + id + "/aktualisieren"), "POST");
        return api<Project>(ed.path());
      });
    }, 10500);
    return () => clearInterval(timer);
  }, [ed, pending]);
  function load() {
    void ed.run(async () => {
      setLooks(await api("heygen/avatare"));
      setSounds(await api("heygen/stimmen?sprache=" + p.thema.sprache));
    });
  }
  function render(retry?: string) {
    void ed.run(async () => {
      set(undefined);
      if (retry)
        await api(ed.path("/renders/" + retry + "/wiederholen"), "POST");
      else
        await api(ed.path("/heygen/render"), "POST", {
          format,
          weg: way,
          bestaetigung: preview?.bestaetigung,
        });
      return api<Project>(ed.path());
    });
  }
  return (
    <>
      <Formats ed={ed} />
      {open && (
        <a href={"#/projekt/" + p.id + "/pruefung"}>
          Freigabe fehlt · Zur Prüfung →
        </a>
      )}
      {demo && <p>HeyGen, Prompt und ZIP benötigen die lokale Version.</p>}
      <div className="columns">
        <article className="stack">
          <h2>HeyGen-Prompt</h2>
          <label>
            Zum manuellen Einfügen
            <textarea {...test("heygen-prompt")} readOnly value={prompt} />
          </label>
          {prompt && <CopyText text={prompt} ed={ed} id="prompt-kopieren" />}
          <h2>Veröffentlichung</h2>
          <p>
            Einblendungen nach dem Studio-Render von Hand hinzufügen. Auf
            YouTube „Veränderte oder synthetische Inhalte“ aktivieren. Vor dem
            Upload Video und Quellen abgleichen.
          </p>
          <a
            {...test("paket-laden")}
            className="button"
            aria-disabled={!ready}
            href={ready ? "/api/" + ed.path("/paket.zip" + query) : undefined}
          >
            <Download />
            Paket als ZIP
          </a>
        </article>
        <article className="stack">
          <h2>Video erzeugen</h2>
          {ed.status && !ed.status.heygen.schluesselVorhanden && (
            <small>
              HeyGen-Schlüssel fehlt. In .env ergänzen und neu starten.
            </small>
          )}
          <button disabled={demo} onClick={load}>
            Avatare und Stimmen laden
          </button>
          <label>
            Avatar
            <select
              value={p.heygen.avatarId}
              onChange={(e) => {
                set(undefined);
                edit(() => {
                  p.heygen.avatarId = e.target.value;
                  p.heygen.stimmeId =
                    looks.find((x) => x.id === e.target.value)
                      ?.standardstimme || "";
                });
              }}
            >
              <option value="">Auswählen</option>
              {!looks.length && p.heygen.avatarId && (
                <option>{p.heygen.avatarId}</option>
              )}
              {looks.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Stimme
            <select
              value={p.heygen.stimmeId}
              onChange={(e) => {
                set(undefined);
                edit(() => (p.heygen.stimmeId = e.target.value));
              }}
            >
              <option value="">Auswählen</option>
              {!sounds.length && p.heygen.stimmeId && (
                <option>{p.heygen.stimmeId}</option>
              )}
              {sounds.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.sprache} {x.eigene ? "· Eigene" : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="formats">
            {(["studio", "agent"] as const).map((x) => (
              <button
                key={x}
                {...test("weg-" + x)}
                aria-pressed={way === x}
                onClick={() => {
                  choose(x);
                  set(undefined);
                }}
              >
                {x === "studio" ? "Studio" : "Video Agent"}
              </button>
            ))}
          </div>
          {way === "agent" && (
            <strong>
              Der Agent kann den Wortlaut ändern. Prüfe das fertige Video
              erneut.
            </strong>
          )}
          <button
            {...test("vorschau-laden")}
            disabled={demo || open}
            onClick={() =>
              ed.run(async () =>
                set(
                  await api(ed.path("/heygen/vorschau"), "POST", {
                    format,
                    weg: way,
                  }),
                ),
              )
            }
          >
            Vorschau laden
          </button>
          {preview && ready && (
            <>
              <details>
                <summary>Anfrage prüfen</summary>
                <pre>{JSON.stringify(preview.anfrage, null, 2)}</pre>
              </details>
              <strong {...test("kosten")}>
                {preview.sekunden} s · {price(preview.kostenUsd)} (Schätzung)
              </strong>
              <button
                {...test("render-bestaetigen")}
                className="primary"
                onClick={() => render()}
              >
                Kostenpflichtig starten · {price(preview.kostenUsd)}
              </button>
            </>
          )}
        </article>
      </div>
      <h2>Verlauf</h2>
      {!history.length && <p>Noch keine Videos in dieser Fassung.</p>}
      {history.map((r) => (
        <article
          key={r.id}
          {...test("render")}
          data-status={r.status}
          className="stack"
        >
          <strong>
            {r.weg} · {r.status === "laeuft" ? "läuft" : r.status} ·{" "}
            {new Date(r.gestartetAm).toLocaleString("de-DE")}
          </strong>
          <span>
            {r.dauerEcht ?? r.dauerGeschaetzt} s ·{" "}
            {price(r.kostenGeschaetztUsd)} geschätzt
          </span>
          {r.fehler && <span>{r.fehler}</span>}
          {r.status === "unklar" && (
            <button disabled={demo} onClick={() => render(r.id)}>
              Originalanfrage mit gleichem Schlüssel wiederholen (24 h)
            </button>
          )}
          {r.dateien.video && (
            <a download href={media(p, r.dateien.video)}>
              Video herunterladen
            </a>
          )}
          {r.dateien.untertitel && (
            <a download href={media(p, r.dateien.untertitel)}>
              Untertitel herunterladen
            </a>
          )}
        </article>
      ))}
    </>
  );
}
export function Log({ ed }: Props) {
  const { p, format, edit } = ed;
  const latest = p.renders.findLast(
    (x) => x.format === format && x.status === "fertig",
  );
  const [note, set] = useState("");
  return (
    <>
      <Formats ed={ed} />
      <form
        key={format}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const num = (name: string) =>
            data.get(name) ? Number(data.get(name)) : null;
          if (!note.trim()) return;
          edit(() =>
            p.lernlog.push({
              id: uid(),
              format,
              datum: new Date().toISOString(),
              kostenUsd: num("cost"),
              dauerGeschaetzt: num("estimate"),
              dauerEcht: num("actual"),
              zuschauerbindungProzent: num("retention"),
              erkenntnis: note.trim(),
            }),
          );
          set("");
          e.currentTarget.reset();
        }}
      >
        <article className="stack">
          <div className="grid">
            <label>
              Geschätzt (s)
              <input
                name="estimate"
                type="number"
                min="0"
                step="any"
                defaultValue={latest?.dauerGeschaetzt}
              />
            </label>
            <label>
              Gemessen (s)
              <input
                name="actual"
                type="number"
                min="0"
                step="any"
                defaultValue={latest?.dauerEcht ?? ""}
              />
            </label>
            <label>
              Kosten (USD)
              <input name="cost" type="number" min="0" step="any" />
            </label>
            <label>
              Zuschauerbindung (%)
              <input
                name="retention"
                type="number"
                min="0"
                max="100"
                step="any"
              />
            </label>
          </div>
          <Field
            area
            id="lernlog-erkenntnis"
            label="Welche Erkenntnis nimmst du mit?"
            value={note}
            set={set}
          />
          <button
            className="primary"
            {...test("lernlog-speichern")}
            disabled={!note.trim()}
          >
            Eintrag speichern
          </button>
        </article>
      </form>
      {p.lernlog
        .slice()
        .reverse()
        .map((x) => (
          <article {...test("lernlog-eintrag")} key={x.id} className="stack">
            <strong>
              {new Date(x.datum).toLocaleDateString("de-DE")} · {x.format}
            </strong>
            {x.erkenntnis}
            <small>
              Schätzung {x.dauerGeschaetzt ?? "–"} s · Ist {x.dauerEcht ?? "–"}{" "}
              s · Kosten {x.kostenUsd ?? "–"} USD · Bindung{" "}
              {x.zuschauerbindungProzent ?? "–"} %
            </small>
            <button
              onClick={() =>
                edit(() => (p.lernlog = p.lernlog.filter((y) => y !== x)))
              }
            >
              <Trash2 />
              Löschen
            </button>
          </article>
        ))}
    </>
  );
}
