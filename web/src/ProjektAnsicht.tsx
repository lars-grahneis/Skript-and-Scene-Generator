import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { dienst } from "@dienst";
import { AppFehler } from "../../shared/fehler.ts";
import { pruefe } from "../../shared/pruefung.ts";
import { FORMATE, type Format, type Motor, type Status } from "../../shared/typen.ts";
import { DesignUmschalter, Fuss } from "./App.tsx";
import { Lernlog } from "./bereiche/Lernlog.tsx";
import { Pruefung } from "./bereiche/Pruefung.tsx";
import { Quellen } from "./bereiche/Quellen.tsx";
import { Skript } from "./bereiche/Skript.tsx";
import { Szenen } from "./bereiche/Szenen.tsx";
import { Thema } from "./bereiche/Thema.tsx";
import { Video } from "./bereiche/Video.tsx";
import type { KiZiel } from "./dienst/typ.ts";
import { merken, nachricht } from "./hilfen.ts";
import { Kontext, type KiLauf, type MotorWahl, type ProjektKontext } from "./kontext.ts";
import { ProjektSpeicher } from "./projektspeicher.ts";
import { BEREICHE, BEREICHSNAME, adresse, type Bereich } from "./route.ts";

const INHALT: Record<Bereich, () => React.JSX.Element> = { thema: Thema, quellen: Quellen, skript: Skript, szenen: Szenen, pruefung: Pruefung, video: Video, lernlog: Lernlog };

/** Offene Eingaben überleben auch den Wechsel zur Projektliste. */
const geoeffnet = new Map<string, ProjektSpeicher>();
addEventListener("beforeunload", (e) => {
  if ([...geoeffnet.values()].some((s) => s.offen)) e.preventDefault();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") for (const s of geoeffnet.values()) if (s.offen) void s.speichere();
});

async function oeffne(id: string): Promise<ProjektSpeicher> {
  const vorhanden = geoeffnet.get(id);
  if (vorhanden?.offen) return vorhanden;
  const neu = new ProjektSpeicher(dienst, await dienst.laden(id));
  geoeffnet.set(id, neu);
  return neu;
}

export function ProjektAnsicht({ id, bereich, status }: { id: string; bereich: Bereich; status: Status | null }) {
  const [speicher, setzeSpeicher] = useState<ProjektSpeicher | null>(null);
  const [fehler, setzeFehler] = useState("");
  useEffect(() => {
    let aktuell = true;
    oeffne(id).then((s) => aktuell && setzeSpeicher(s), (e) => aktuell && setzeFehler(nachricht(e)));
    return () => { aktuell = false; };
  }, [id]);

  if (speicher) return <Geladen speicher={speicher} bereich={bereich} status={status} />;
  return (
    <main className="start">
      {fehler ? <p className="meldung" role="alert" data-testid="fehlermeldung">{fehler}</p> : <p role="status">Projekt wird geladen …</p>}
      <p><a href="#/">Zu den Projekten</a></p>
    </main>
  );
}

const STATUSTEXT = { gespeichert: "Gespeichert", speichert: "Speichert …", fehler: "Nicht gespeichert" } as const;

function Geladen({ speicher, bereich, status }: { speicher: ProjektSpeicher; bereich: Bereich; status: Status | null }) {
  const stand = useSyncExternalStore(speicher.abonniere, speicher.lies);
  const { projekt } = stand;
  const [format, setzeFormatWert] = useState<Format>(() => FORMATE.find((f) => f === merken.lies("tab", `format-${projekt.id}`)) ?? "youtube");
  const [motor, setzeMotorWert] = useState<MotorWahl>(() => (["claude", "codex", "zwischenablage"] as const).find((m) => m === merken.lies("lokal", "motor")) ?? "claude");
  const [ki, setzeKi] = useState<KiLauf | null>(null);
  const kiAktiv = useRef(false);
  const [fehler, setzeFehler] = useState("");
  const [notiz, setzeNotiz] = useState<{ text: string; zurueck?: () => void } | null>(null);
  const sprung = useRef<string | null>(null);
  const [sprungNr, setzeSprungNr] = useState(0);

  useEffect(() => {
    document.title = `${projekt.thema.titel || "Ohne Titel"} · ${BEREICHSNAME[bereich]} · Avatorium`;
  }, [projekt.thema.titel, bereich]);
  useEffect(() => {
    if (!sprung.current) scrollTo({ top: 0 });
  }, [bereich]);
  useEffect(() => {
    const el = sprung.current && document.getElementById(sprung.current);
    if (!el) return;
    sprung.current = null;
    el.scrollIntoView({ block: el.clientHeight > innerHeight / 2 ? "start" : "center" });
    el.focus({ preventScroll: true });
  }, [sprungNr, bereich]);
  useEffect(() => {
    if (!notiz) return;
    const uhr = setTimeout(() => setzeNotiz(null), notiz.zurueck ? 12_000 : 6_000);
    return () => clearTimeout(uhr);
  }, [notiz]);

  const melde = useCallback((e: unknown) => setzeFehler(nachricht(e)), []);
  const sage = useCallback((text: string, zurueck?: () => void) => setzeNotiz({ text, ...(zurueck && { zurueck }) }), []);

  const starteKi = useCallback(async (m: Motor, ziel: KiZiel) => {
    if (kiAktiv.current) return;
    kiAktiv.current = true;
    setzeFehler("");
    setzeKi({ ziel, motor: m, seit: Date.now() });
    try {
      speicher.uebernehme(await speicher.nachSpeichern(() => dienst.ki(speicher.lies().projekt.id, m, ziel)));
      sage("Vorschlag übernommen. Bitte fachlich prüfen.");
    } catch (e) {
      const netz = e instanceof AppFehler && e.code === "netz";
      setzeFehler(netz ? "Die Verbindung ist während des KI-Auftrags abgebrochen. Läuft die App noch, arbeitet sie weiter. Lade die Seite in ein paar Minuten neu." : nachricht(e));
    } finally {
      kiAktiv.current = false;
      setzeKi(null);
    }
  }, [speicher, sage]);

  const wert = useMemo<ProjektKontext>(() => ({
    projekt, speicher, format, status, motor, ki, starteKi, melde, sage,
    aendere: (fn) => { setzeFehler(""); speicher.aendere(fn); },
    setzeFormat: (f) => { merken.setze("tab", `format-${projekt.id}`, f); setzeFormatWert(f); },
    setzeMotor: (m) => { merken.setze("lokal", "motor", m); setzeMotorWert(m); },
    springe: (b, element) => {
      sprung.current = element ?? null;
      setzeSprungNr((n) => n + 1);
      location.hash = adresse(projekt.id, b);
    },
  }), [projekt, speicher, format, status, motor, ki, starteKi, melde, sage]);

  const offen = useMemo(() => pruefe(projekt, format).offen.length, [projekt, format]);
  const Bereichsinhalt = INHALT[bereich];
  const text = stand.fehler ?? fehler;

  return (
    <Kontext value={wert}>
      <a className="sprungmarke" href="#inhalt" onClick={(e) => { e.preventDefault(); document.getElementById("inhalt")?.focus(); }}>Zum Inhalt</a>
      <header className="kopf">
        <a className="marke" href="#/" aria-label="Avatorium, zu den Projekten">Avatorium</a>
        <span className="projekttitel" title={projekt.thema.titel}>{projekt.thema.titel || "Ohne Titel"}</span>
        <span className="kopf-rechts">
          <span className="speicherstatus" role="status" data-testid="speicherstatus" data-status={stand.status}>{STATUSTEXT[stand.status]}</span>
          <DesignUmschalter />
        </span>
      </header>
      <nav className="schritte" aria-label="Arbeitsschritte">
        <ol>
          {BEREICHE.map((b) => (
            <li key={b}>
              <a href={adresse(projekt.id, b)} data-testid={`schritt-${b}`} aria-current={b === bereich ? "page" : undefined}>
                {BEREICHSNAME[b]}
                {b === "pruefung" && offen > 0 && <span className="zahl mono" aria-label={`${offen} offen`}>{offen}</span>}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <main id="inhalt" tabIndex={-1}>
        {text && (
          <div className="meldung" role="alert" data-testid="fehlermeldung">
            <p>{text}</p>
            {stand.konflikt ? (
              <p className="knopfreihe">
                <button type="button" className="knopf" onClick={() => speicher.loeseKonflikt("meiner")}>Meinen Stand speichern</button>
                <button type="button" className="knopf" onClick={() => speicher.loeseKonflikt("anderer")}>Meine Eingaben verwerfen, anderen Stand laden</button>
              </p>
            ) : stand.fehler ? (
              <button type="button" className="knopf" onClick={() => void speicher.speichere()}>Erneut speichern</button>
            ) : (
              <button type="button" className="knopf" onClick={() => setzeFehler("")}>Schließen</button>
            )}
          </div>
        )}
        <Bereichsinhalt />
      </main>
      <div className="notiz" role="status">
        {notiz && (
          <p>
            {notiz.text}
            {notiz.zurueck && <button type="button" className="textknopf" onClick={() => { notiz.zurueck?.(); setzeNotiz(null); }}>Rückgängig</button>}
          </p>
        )}
      </div>
      <Fuss />
    </Kontext>
  );
}
