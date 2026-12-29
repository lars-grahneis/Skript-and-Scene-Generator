import { useSyncExternalStore } from "react";
import { invalidate, project, type Project, type Format } from "./model";
import sample from "../demo/projekt.json";
declare const DEMO: boolean;
export const demo = DEMO;
export const uid = () => crypto.randomUUID();
export const media = (p: Project, file: string) =>
  demo ? "./medien/" + file : "/api/projekte/" + p.id + "/medien/" + file;
export const errorText = (e: unknown) =>
  e instanceof TypeError
    ? "Verbindung prüfen und erneut versuchen."
    : e instanceof Error
      ? e.message
      : "Vorgang fehlgeschlagen. Bitte erneut versuchen.";
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  if (demo) throw Error("Lokale Version erforderlich.");
  const file = body instanceof File;
  const response = await fetch("/api/" + path, {
    method,
    headers: body
      ? { "Content-Type": file ? body.type : "application/json" }
      : {},
    body: file ? body : JSON.stringify(body),
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json();
  if (!response.ok) throw Error(data.fehler.nachricht);
  return data;
}
export const examples = demo ? [project.parse(sample)] : [];
type Status = Awaited<ReturnType<typeof import("./ai").status>>;
export class Editor {
  p: Project;
  saved: Project;
  format: Format;
  status: Status | null = null;
  busy = false;
  error = "";
  state: "gespeichert" | "fehler" | "speichert" = "gespeichert";
  private timer?: number;
  private writing?: Promise<void>;
  private changes = 0;
  private listeners = new Set<() => void>();
  private tick = 0;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  snapshot = () => this.tick;
  notify = () => {
    this.tick++;
    this.listeners.forEach((fn) => fn());
  };
  constructor(p: Project) {
    this.saved = p;
    this.p = structuredClone(p);
    this.format =
      sessionStorage.getItem(p.id) === "linkedin" ? "linkedin" : "youtube";
    if (!demo)
      api<Status>("status")
        .then((x) => {
          this.status = x;
          this.notify();
        })
        .catch(this.report);
  }
  report = (error: unknown) => {
    this.error = errorText(error);
    this.notify();
  };
  choose = (f: Format) => {
    sessionStorage.setItem(this.p.id, f);
    this.format = f;
    this.notify();
  };
  path = (suffix = "") => "projekte/" + this.p.id + suffix;
  edit = (fn: (p: Project) => void) => {
    if (this.busy) return;
    const previous = structuredClone(this.p);
    fn(this.p);
    invalidate(previous, this.p);
    this.changes++;
    this.state = "speichert";
    this.notify();
    clearTimeout(this.timer);
    this.timer = window.setTimeout(
      () => void this.flush().catch(this.report),
      320,
    );
  };
  flush = async (): Promise<void> => {
    clearTimeout(this.timer);
    if (this.writing) {
      await this.writing;
      return this.flush();
    }
    if (this.state === "gespeichert") return;
    const number = this.changes;
    const copy = structuredClone(this.p);
    this.writing = (async () => {
      try {
        let updated: Project;
        if (demo) {
          updated = invalidate(this.saved, copy);
          updated.revision++;
          examples[0] = updated;
        } else updated = await api<Project>(this.path(), "PUT", copy);
        this.saved = updated;
        if (number === this.changes) {
          this.p = structuredClone(updated);
          this.state = "gespeichert";
          this.error = "";
        } else this.p.revision = updated.revision;
      } catch (e) {
        this.state = "fehler";
        throw e;
      }
    })();
    try {
      await this.writing;
    } finally {
      this.writing = undefined;
      this.notify();
    }
    if (number !== this.changes) return this.flush();
  };
  run = async (fn: () => Promise<Project | void>) => {
    if (this.busy) return;
    this.busy = true;
    this.error = "";
    this.notify();
    try {
      await this.flush();
      const p = await fn();
      if (p) {
        this.saved = p;
        this.p = structuredClone(p);
      }
    } catch (e) {
      this.report(e);
    } finally {
      this.busy = false;
      this.notify();
    }
  };
}
export function useEditor(editor: Editor) {
  useSyncExternalStore(editor.subscribe, editor.snapshot);
  return editor;
}
