import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Sun,
  Moon,
  Plus,
  ArrowUpRight,
  Trash2,
  FolderOpen,
  Check,
  BookOpen,
  Clapperboard,
  FileText,
  NotebookPen,
  ShieldCheck,
  Video as Camera,
  Target,
} from "lucide-react";
import { api, demo, examples, Editor, errorText, useEditor } from "./editor";
import { test } from "./controls";
import { type Project } from "./model";
import { Topic, Sources, Script, Review } from "./content";
import { Scenes } from "./scenes";
import { Video, Log } from "./video";
import "./style.css";
const steps = [
  ["thema", "Thema", Target, Topic],
  ["quellen", "Quellen", BookOpen, Sources],
  ["skript", "Skript", FileText, Script],
  ["szenen", "Szenen", Clapperboard, Scenes],
  ["pruefung", "Prüfung", ShieldCheck, Review],
  ["video", "Video", Camera, Video],
  ["lernlog", "Lernlog", NotebookPen, Log],
] as const;
function Home() {
  const [list, show] = useState<
    { id: string; titel: string; aktualisiertAm: string }[]
  >([]);
  const [title, set] = useState("");
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    if (demo) show(examples.map((p) => ({ ...p, titel: p.thema.titel })));
    else
      api<typeof list>("projekte")
        .then(show)
        .catch((e) => report(errorText(e)));
  }, []);
  return (
    <main className="home stack">
      <div className="hero">
        <div>
          <small className="eyebrow">AVATORIUM　 /　 LEHRVIDEOS</small>
          <h1>Meine Projekte</h1>
          <p>Vom Lernziel zum geprüften Lehrvideo.</p>
        </div>
        <div className="motif" aria-hidden="true">
          {Array.from({ length: 45 }, (_, i) => (
            <i
              key={i}
              style={{
                height:
                  10 +
                  Math.abs(Math.sin(i * 0.22) * Math.cos(i * 0.51)) * 90 +
                  "%",
              }}
            />
          ))}
        </div>
      </div>
      {!demo && (
        <form
          className="create"
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            try {
              const p = await api<Project>("projekte", "POST", {
                thema: { titel: title },
              });
              location.hash = "/projekt/" + p.id + "/thema";
            } catch (e) {
              report(errorText(e));
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Neues Lehrvideo
            <input
              placeholder="Titel eingeben"
              maxLength={200}
              required
              {...test("projekt-neu-titel")}
              value={title}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <button className="primary" {...test("projekt-neu")} disabled={busy}>
            <Plus />
            Projekt anlegen
          </button>
        </form>
      )}
      {error && (
        <p role="alert" {...test("fehlermeldung")}>
          {error}
        </p>
      )}
      <h2>
        <FolderOpen /> {demo ? "Beispielprojekt" : "Zuletzt bearbeitet"}
      </h2>
      {!list.length && (
        <p>
          Deine Projekte erscheinen hier, sobald du einen Titel angelegt hast.
        </p>
      )}
      {list.map((p) => (
        <article key={p.id} className="row card">
          <a {...test("projekt-karte")} href={"#/projekt/" + p.id + "/thema"}>
            <ArrowUpRight />
            {p.titel}
          </a>
          <small>
            {new Date(p.aktualisiertAm).toLocaleDateString("de-DE")}
          </small>
          {!demo && (
            <button
              aria-label={"Projekt löschen " + p.titel}
              onClick={async () => {
                if (confirm("Projekt und Medien dauerhaft löschen?"))
                  try {
                    await api("projekte/" + p.id, "DELETE");
                    show(list.filter((x) => x !== p));
                  } catch (e) {
                    report(errorText(e));
                  }
              }}
            >
              <Trash2 />
            </button>
          )}
        </article>
      ))}
    </main>
  );
}
const editors = new Map<string, Editor>();
function Workspace({ ed, step }: { ed: Editor; step: string }) {
  const { p, state, busy, error } = useEditor(ed);
  const [active, title, , Panel] = steps.find((s) => s[0] === step) || steps[0];
  return (
    <main className="stack">
      <div className="row heading">
        <div>
          <small>{p.thema.titel}</small>
          <h1>{title}</h1>
        </div>
        <span role="status" {...test("speicherstatus")} data-status={state}>
          {state === "gespeichert" && <Check />}
          {state === "gespeichert"
            ? demo
              ? "Im Tab gespeichert"
              : "Gespeichert"
            : state === "speichert"
              ? "Speichert …"
              : "Speicherfehler"}{" "}
          {busy && " · In Arbeit …"}
        </span>
      </div>
      <nav>
        {steps.map(([slug, name, Icon]) => (
          <a
            key={slug}
            href={"#/projekt/" + p.id + "/" + slug}
            {...test("schritt-" + slug)}
            aria-current={active === slug ? "page" : undefined}
          >
            <Icon />
            {name}
          </a>
        ))}
      </nav>
      {error && (
        <div role="alert" {...test("fehlermeldung")}>
          {error}{" "}
          {state === "fehler" && (
            <>
              <button onClick={() => ed.flush().catch(ed.report)}>
                Erneut speichern
              </button>
              <button
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([JSON.stringify(p, null, 2)]),
                  );
                  a.download = "entwurf.json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                }}
              >
                Entwurf sichern
              </button>
            </>
          )}
        </div>
      )}
      <fieldset className="stack" disabled={busy}>
        <Panel key={active === "video" ? ed.format : active} ed={ed} />
      </fieldset>
    </main>
  );
}
function ProjectPage({ id, step }: { id: string; step: string }) {
  const [editor, set] = useState(editors.get(id));
  const [error, report] = useState("");
  useEffect(() => {
    if (editor) return;
    const load = async () => {
      const p = demo ? examples[0] : await api<Project>("projekte/" + id);
      const ed = new Editor(p);
      editors.set(id, ed);
      set(ed);
    };
    load().catch((e) => report(errorText(e)));
  }, [id, editor]);
  return editor ? (
    <Workspace ed={editor} step={step} />
  ) : (
    <main {...test("fehlermeldung")}>{error || "Lädt …"}</main>
  );
}
function App() {
  const [hash, route] = useState(location.hash);
  const [light, toggle] = useState(localStorage.getItem("design") === "light");
  useEffect(() => {
    const design = light ? "light" : "dark";
    document.documentElement.dataset.theme = design;
    localStorage.setItem("design", design);
  }, [light]);
  useEffect(() => {
    const change = () => {
      route(location.hash);
      window.scrollTo(0, 0);
    };
    const warn = (e: BeforeUnloadEvent) => {
      if ([...editors.values()].some((ed) => ed.state !== "gespeichert")) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("hashchange", change);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("hashchange", change);
      window.removeEventListener("beforeunload", warn);
    };
  }, []);
  const match = hash.match(/^#\/projekt\/([a-z0-9-]+)\/([a-z]+)$/);
  return (
    <>
      <header>
        <div className="row bar">
          <a className="brand" href="#/">
            <svg aria-hidden="true" viewBox="0 0 40 36">
              <path
                fill="currentColor"
                d="M1 34 16 2h8l15 32H29L20 13 11 34Z"
              />
              <path fill="var(--pink)" d="m17 24 9 5-9 5z" />
            </svg>
            Avatorium
          </a>
          {match && (
            <a href="#/">
              <FolderOpen /> Projekte
            </a>
          )}
          <button
            {...test("design-umschalter")}
            onClick={() => toggle(!light)}
            aria-label={light ? "Dunkles Design" : "Helles Design"}
          >
            {light ? <Moon /> : <Sun />}
          </button>
        </div>
      </header>
      {demo && (
        <div className="banner" {...test("demo-hinweis")}>
          Demo · Änderungen bleiben bis zum Neuladen im Tab. KI und HeyGen
          benötigen die lokale Version.
        </div>
      )}
      {match ? (
        <ProjectPage key={match[1]} id={match[1]} step={match[2]} />
      ) : (
        <Home />
      )}
      <footer>
        Lars Grahneis, Assistenzarzt Pathologie, Universitätsklinikum des
        Saarlandes (UKS), Homburg
        <br />
        Privates Projekt, kein Angebot des UKS.
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
