import { useState } from "react";
import { flushSync } from "react-dom";
import {
  ArrowUp,
  ArrowDown,
  Scissors,
  Trash2,
  Plus,
  UserRound,
  Image,
  Clock3,
  Sparkles,
} from "lucide-react";
import {
  scene,
  seconds,
  split,
  blocked,
  clock,
  picture,
  type Scene,
  type Project,
} from "./model";
import { AI, Check, Field, Choice, Formats, jump, test } from "./controls";
import { api, media, uid, demo, type Editor } from "./editor";
export function Track({ ed }: { ed: Editor }) {
  const { p, format } = ed;
  const list = p.fassungen[format].szenen;
  const times = list.map((s) => seconds(s, p.thema.sprache));
  const duration = times.reduce((a, b) => a + b, 0);
  const [min, max] = format === "youtube" ? [240, 480] : [60, 90];
  const ticks = Math.ceil(duration / 30);
  return (
    <article className="track stack">
      <div className="row">
        <Formats ed={ed} />
        <span className="time" {...test("gesamtdauer")}>
          <Clock3 /> {clock(duration)} <small> · {list.length} Szenen</small>
        </span>
      </div>
      <div {...test("zeitleiste")} className="scroll">
        <div
          style={{
            minWidth: Math.max(
              duration * 3,
              500,
              (duration * 30) / Math.min(...times.filter((t) => t > 0)),
            ),
          }}
        >
          <div className="ruler">
            {Array.from({ length: ticks }, (_, i) => (
              <span key={i} style={{ left: (100 * i * 30) / duration + "%" }}>
                {clock(i * 30)}
              </span>
            ))}
          </div>
          <div className="clips">
            {list.map((s, i) => (
              <button
                key={s.id}
                className={s.art}
                style={{
                  width:
                    (duration
                      ? (times[i] / duration) * 100
                      : 100 / list.length) + "%",
                }}
                onClick={() => jump("scene-" + s.id)}
                title={s.einblendung + " · " + times[i] + " s"}
                aria-label={"Szene " + String(i + 1).padStart(2, "0")}
              >
                <b>{String(i + 1).padStart(2, "0")}</b>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 100 32"
                  preserveAspectRatio="none"
                >
                  {Array.from({ length: 28 }, (_, j) => {
                    const h =
                      2 +
                      Math.abs(Math.sin(j * 31 + i) * Math.cos(j * 7 + i)) * 29;
                    return (
                      <rect
                        key={j}
                        x={j * 3.6}
                        y={16 - h / 2}
                        width="2.4"
                        height={h}
                        rx="1"
                      />
                    );
                  })}
                </svg>
              </button>
            ))}
            {!list.length && (
              <p>
                Noch keine Szenen. Erstelle sie aus dem Skript oder füge eine
                Szene hinzu.
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="row">
        <small>
          <i /> Avatar　
          <i className="pink" /> Bild　 ·　
          {p.thema.sprache === "de" ? 130 : 150} Wörter/min · unbelegter
          Startwert
        </small>
        {(duration < min || duration > max) && (
          <small className="accent">
            Außerhalb der Zieldauer {clock(min)}–{clock(max)}
          </small>
        )}
      </div>
    </article>
  );
}
const blobs = new Map<string, string>();
function Picture({ ed, s }: { ed: Editor; s: Scene }) {
  const { p, edit, format } = ed,
    b = s.bild;
  function upload(file: File) {
    if (!demo)
      return ed.run(() =>
        api<Project>(
          ed.path(
            "/bilder?format=" + format + "&szeneId=" + encodeURIComponent(s.id),
          ),
          "POST",
          file,
        ),
      );
    if (
      !["image/png", "image/jpeg"].includes(file.type) ||
      file.size > 32 * 1024 * 1024
    )
      return ed.report(Error("PNG oder JPEG bis 32 MB wählen."));
    const datei = uid() + "." + file.type.split("/")[1];
    blobs.set(datei, URL.createObjectURL(file));
    edit(
      () =>
        (s.bild = {
          datei,
          herkunft: "sonstige",
          kiErzeugt: false,
          anonymisiert: false,
          rechteGeklaert: false,
          quelle: "",
        }),
    );
  }
  return (
    <div className="stack">
      <label>
        Bild · PNG oder JPEG bis 32 MB
        <input
          type="file"
          accept="image/png,image/jpeg"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) upload(file);
            e.target.value = "";
          }}
        />
      </label>
      {b && (
        <>
          <img
            src={blobs.get(b.datei) || media(p, b.datei)}
            alt={s.bildidee || "Szenenbild"}
          />
          <Choice
            label="Herkunft"
            items={picture.shape.herkunft.options}
            value={b.herkunft}
            disabled={blocked(b)}
            set={(v) => edit(() => (b.herkunft = v))}
          />
          <Field
            label="Bildquelle"
            value={b.quelle}
            set={(v) => edit(() => (b.quelle = v))}
          />
          <Check
            label="KI-erzeugt"
            value={b.kiErzeugt}
            disabled={blocked(b)}
            set={(v) => edit(() => (b.kiErzeugt = v))}
          />
          {blocked(b) && (
            <strong>
              KI-Histologie gesperrt. Bitte Bild ersetzen oder entfernen.
            </strong>
          )}
          <Check
            label="Anonymisiert"
            value={b.anonymisiert}
            set={(v) => edit(() => (b.anonymisiert = v))}
          />
          <Check
            label="Rechte geklärt"
            value={b.rechteGeklaert}
            set={(v) => edit(() => (b.rechteGeklaert = v))}
          />
          <button onClick={() => edit(() => (s.bild = null))}>
            Bild entfernen
          </button>
        </>
      )}
    </div>
  );
}
export function Scenes({ ed }: { ed: Editor }) {
  const { p, edit, format } = ed;
  const list = p.fassungen[format].szenen;
  const [regen, set] = useState("");
  function move(i: number, to: number) {
    const card = document.getElementById("scene-" + list[i].id);
    const button = document.activeElement;
    const top = card?.getBoundingClientRect().top ?? 0;
    flushSync(() => edit(() => list.splice(to, 0, ...list.splice(i, 1))));
    if (!card) return;
    // Keep the moved scene under the pointer instead of showing its neighbour.
    window.scrollBy({
      top: card.getBoundingClientRect().top - top,
      behavior: "instant",
    });
    const enabled = card.querySelector<HTMLElement>(
      ".tools button:not(:disabled)",
    );
    const next =
      button instanceof HTMLButtonElement &&
      card.contains(button) &&
      !button.disabled
        ? button
        : enabled;
    next?.focus({ preventScroll: true });
  }
  return (
    <>
      <Track ed={ed} />
      <AI
        key={format}
        ed={ed}
        task={format === "youtube" ? "szenen" : "kurzfassung"}
      />
      {list.map((s, i) => {
        const halves = split(s.sprechtext);
        return (
          <article
            className="stack scene"
            key={s.id}
            {...test("szene")}
            data-szene-id={s.id}
            id={"scene-" + s.id}
            tabIndex={-1}
          >
            <div className="row">
              <h2>
                {s.art === "avatar" ? <UserRound /> : <Image />} Szene{" "}
                {String(i + 1).padStart(2, "0")}{" "}
                <small {...test("szene-dauer")}>
                  {seconds(s, p.thema.sprache)} s
                </small>
              </h2>
              <div className="tools">
                <button
                  {...test("szene-hoch")}
                  aria-label="Nach vorn"
                  disabled={!i}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp />
                </button>
                <button
                  {...test("szene-runter")}
                  aria-label="Nach hinten"
                  disabled={i === list.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown />
                </button>
                <button
                  {...test("szene-teilen")}
                  disabled={!halves}
                  onClick={() =>
                    halves &&
                    edit(() => {
                      s.sprechtext = halves[0];
                      list.splice(i + 1, 0, {
                        ...structuredClone(s),
                        id: uid(),
                        sprechtext: halves[1],
                      });
                    })
                  }
                >
                  <Scissors />
                  Teilen
                </button>
                <button
                  aria-label="Szene neu erzeugen"
                  title="Szene neu erzeugen"
                  onClick={() => set(regen === s.id ? "" : s.id)}
                >
                  <Sparkles />
                </button>
                <button
                  aria-label="Szene löschen"
                  {...test("szene-loeschen")}
                  onClick={() => edit(() => list.splice(i, 1))}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
            {regen === s.id && <AI ed={ed} task="szene" sceneId={s.id} />}
            <div className="columns">
              <div className="stack">
                <Field
                  label="Sprechtext"
                  id="szene-sprechtext"
                  area
                  value={s.sprechtext}
                  set={(v) => edit(() => (s.sprechtext = v))}
                />
                <Field
                  label="Regie"
                  value={s.regie}
                  set={(v) => edit(() => (s.regie = v))}
                />
              </div>
              <div className="stack">
                <Choice
                  label="Szenentyp"
                  items={scene.shape.art.options}
                  value={s.art}
                  set={(v) => edit(() => (s.art = v))}
                />
                <Field
                  label="Einblendung"
                  value={s.einblendung}
                  set={(v) => edit(() => (s.einblendung = v))}
                />
                <Field
                  label="Bildidee"
                  value={s.bildidee}
                  set={(v) => edit(() => (s.bildidee = v))}
                />
                {s.art === "bild" && !s.sprechtext.trim() && (
                  <label>
                    Standdauer in Sekunden
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={s.standdauer || ""}
                      onChange={(e) =>
                        edit(() => (s.standdauer = Number(e.target.value)))
                      }
                    />
                  </label>
                )}
                {(s.art === "bild" || s.bild) && <Picture ed={ed} s={s} />}
              </div>
            </div>
          </article>
        );
      })}
      <button
        className="primary"
        {...test("szene-hinzufuegen")}
        onClick={() =>
          edit(() =>
            list.push({
              id: uid(),
              art: "avatar",
              sprechtext: "",
              regie: "",
              bildidee: "",
              einblendung: "",
              standdauer: 5,
              bild: null,
            }),
          )
        }
      >
        <Plus />
        Szene hinzufügen
      </button>
    </>
  );
}
