import { useState } from "react";
import { Sparkles, Copy } from "lucide-react";
import { api, demo, type Editor } from "./editor";
import { type Project } from "./model";
export const test = (id?: string) => ({ "data-testid": id });
export function Field({
  label,
  value,
  set,
  id,
  area = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  id?: string;
  area?: boolean;
}) {
  const props = {
    ...test(id),
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      set(e.target.value),
  };
  return (
    <label>
      {label}
      {area ? <textarea {...props} /> : <input {...props} />}
    </label>
  );
}
export function Check({
  label,
  value,
  set,
  id,
  disabled,
}: {
  label: string;
  value: boolean;
  set: (v: boolean) => void;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        {...test(id)}
        checked={value}
        disabled={disabled}
        onChange={(e) => set(e.target.checked)}
      />
      {label}
    </label>
  );
}
export function Choice<T extends string>({
  label,
  value,
  set,
  items,
  id,
  disabled,
}: {
  label: string;
  value: T;
  set: (x: T) => void;
  items: readonly T[];
  id?: string;
  disabled?: boolean;
}) {
  return (
    <label>
      {label}
      <select
        disabled={disabled}
        {...test(id)}
        value={value}
        onChange={(e) => set(e.target.value as T)}
      >
        {items.map((x) => (
          <option key={x} value={x}>
            {x[0].toUpperCase() + x.slice(1)}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Formats({ ed }: { ed: Editor }) {
  return (
    <div className="formats">
      {(["youtube", "linkedin"] as const).map((f) => (
        <button
          key={f}
          {...test("format-" + f)}
          aria-pressed={ed.format === f}
          onClick={() => ed.choose(f)}
        >
          {f === "youtube" ? "YouTube · 16:9" : "LinkedIn · 9:16"}
        </button>
      ))}
    </div>
  );
}
export function CopyText({
  text,
  ed,
  id,
}: {
  text: string;
  ed: Editor;
  id?: string;
}) {
  const [done, set] = useState(false);
  return (
    <button
      {...test(id)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set(true);
          setTimeout(() => set(false), 2000);
        } catch {
          ed.report(Error("Bitte Text markieren und manuell kopieren."));
        }
      }}
    >
      <Copy />
      {done ? "Kopiert" : "Prompt kopieren"}
    </button>
  );
}
export function AI({
  ed,
  task,
  sceneId,
}: {
  ed: Editor;
  task: string;
  sceneId?: string;
}) {
  const [motor, choose] = useState("zwischenablage");
  const [prompt, show] = useState("");
  const [answer, write] = useState("");
  const args = {
    aufgabe: task,
    format: ed.format,
    ...(sceneId ? { szeneId: sceneId } : {}),
  };
  const missing =
    motor !== "zwischenablage" &&
    ed.status &&
    !ed.status[motor as "claude" | "codex"].verfuegbar;
  const start = (paste = false) =>
    ed.run(async () => {
      if (!paste && motor === "zwischenablage") {
        const result = await api<{ prompt: string; schema: object }>(
          ed.path("/ki/prompt?" + new URLSearchParams(args)),
        );
        show(result.prompt + "\nJSON-Schema\n" + JSON.stringify(result.schema));
        return;
      }
      const updated = await api<Project>(
        ed.path("/ki" + (paste ? "/einfuegen" : "")),
        "POST",
        { ...args, motor, antwort: answer },
      );
      show("");
      write("");
      return updated;
    });
  return (
    <div className="ai">
      <div className="row">
        <Sparkles />
        <strong>
          {sceneId
            ? "Szene neu erzeugen"
            : task === "quellen"
              ? "Quellen recherchieren"
              : task === "skript"
                ? "Skript und Aussagen ersetzen"
                : task === "kurzfassung"
                  ? "Kurzfassung aus YouTube erstellen"
                  : "Szenen aus Skript erstellen"}
        </strong>
        {demo ? (
          <small>KI benötigt die lokale Version.</small>
        ) : (
          <>
            <select
              aria-label="KI wählen"
              {...test("ki-motor")}
              value={motor}
              onChange={(e) => {
                choose(e.target.value);
                show("");
              }}
            >
              <option value="claude">Claude</option>
              <option value="codex">ChatGPT (Codex)</option>
              <option value="zwischenablage">Zwischenablage</option>
            </select>
            <button
              {...test("ki-start")}
              disabled={!!missing || ed.busy}
              onClick={() => start()}
            >
              {ed.busy
                ? "In Arbeit …"
                : motor === "zwischenablage"
                  ? "Prompt anzeigen"
                  : "Starten"}
            </button>
            {missing && <span>Programm fehlt. Zwischenablage wählen.</span>}
          </>
        )}
      </div>
      {prompt && (
        <div className="stack">
          <label>
            Auftrag
            <textarea readOnly {...test("ki-prompt")} value={prompt} />
          </label>
          <CopyText ed={ed} text={prompt} />
          <Field
            area
            id="ki-antwort"
            label="JSON-Antwort"
            value={answer}
            set={write}
          />
          <button {...test("ki-einfuegen")} onClick={() => start(true)}>
            Antwort übernehmen
          </button>
        </div>
      )}
    </div>
  );
}
export function jump(id: string) {
  const el = document.getElementById(id);
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "center" });
}
