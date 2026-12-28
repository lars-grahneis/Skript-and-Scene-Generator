import { useEffect, useId, useState } from "react";
import type { Aufgabe, Motor } from "../../../shared/typen.ts";
import { dienst } from "@dienst";
import type { KiZiel } from "../dienst/typ.ts";
import { nachricht } from "../hilfen.ts";
import { useProjekt, type MotorWahl } from "../kontext.ts";
import { Auswahlfeld } from "./Felder.tsx";
import { Kopieren } from "./Kopieren.tsx";

export const MOTORNAME: Record<Motor, string> = { claude: "Claude", codex: "ChatGPT (Codex)" };
const MOTORWAHL: [MotorWahl, string][] = [["claude", MOTORNAME.claude], ["codex", MOTORNAME.codex], ["zwischenablage", "Zwischenablage"]];

const TITEL: Record<Aufgabe, string> = {
  quellen: "Quellen suchen", skript: "Skript schreiben", szenen: "Szenen erstellen", kurzfassung: "Kurzfassung erstellen", szene: "Szene neu erzeugen",
};

function Laufzeit({ seit }: { seit: number }) {
  const [jetzt, setze] = useState(seit);
  useEffect(() => {
    const uhr = setInterval(() => setze(Date.now()), 1000);
    return () => clearInterval(uhr);
  }, []);
  const s = Math.max(0, Math.floor((jetzt - seit) / 1000));
  return <span className="mono" aria-hidden="true">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
}

function Zwischenablage({ ziel, onFertig }: { ziel: KiZiel; onFertig?: () => void }) {
  const { projekt, speicher, melde, sage } = useProjekt();
  const id = useId();
  const [prompt, setzePrompt] = useState("");
  const [fehler, setzeFehler] = useState("");
  const [antwort, setzeAntwort] = useState("");
  const [laeuft, setzeLaeuft] = useState(false);
  const { aufgabe, format, szeneId } = ziel;

  useEffect(() => {
    let aktuell = true;
    speicher
      .nachSpeichern(() => dienst.kiPrompt(projekt.id, { aufgabe, format, szeneId }))
      .then((p) => aktuell && (setzePrompt(p), setzeFehler("")), (e) => aktuell && (setzePrompt(""), setzeFehler(nachricht(e))));
    return () => { aktuell = false; };
  }, [speicher, projekt.id, projekt.revision, aufgabe, format, szeneId]);

  const einfuegen = async () => {
    setzeLaeuft(true);
    try {
      speicher.uebernehme(await speicher.nachSpeichern(() => dienst.kiEinfuegen(projekt.id, ziel, antwort)));
      setzeAntwort("");
      sage("Antwort übernommen. Bitte fachlich prüfen.");
      onFertig?.();
    } catch (e) {
      melde(e);
    } finally {
      setzeLaeuft(false);
    }
  };

  return (
    <ol className="ablage">
      <li>
        <label htmlFor={`${id}-p`}>Diesen Prompt in ein Chatfenster deiner Wahl kopieren</label>
        <textarea id={`${id}-p`} data-testid="ki-prompt" readOnly rows={5} value={prompt || fehler} />
        <Kopieren text={prompt} name="Prompt kopieren" />
      </li>
      <li>
        <label htmlFor={`${id}-a`}>Antwort hier einfügen</label>
        <textarea id={`${id}-a`} data-testid="ki-antwort" rows={5} value={antwort} onChange={(e) => setzeAntwort(e.target.value)} spellCheck={false} />
        <button type="button" className="knopf haupt" data-testid="ki-einfuegen" disabled={!antwort.trim() || laeuft} onClick={() => void einfuegen()}>Antwort übernehmen</button>
      </li>
    </ol>
  );
}

export function KiPanel({ ziel, wirkung, onAbbruch }: { ziel: KiZiel; wirkung: string; onAbbruch?: () => void }) {
  const { status, motor, setzeMotor, ki, starteKi } = useProjekt();
  const programm = motor === "zwischenablage" ? null : motor;
  const fehlt = programm !== null && status !== null && !status[programm].verfuegbar;
  return (
    <section className="ki" id="ki" tabIndex={-1} aria-label="KI-Auftrag">
      <div className="ki-zeile">
        <Auswahlfeld label="KI" wert={motor} setze={setzeMotor} werte={MOTORWAHL} testid="ki-motor" gesperrt={ki !== null} />
        {programm && (
          <button type="button" className="knopf haupt" data-testid="ki-start" disabled={ki !== null || fehlt || status === null} onClick={() => void starteKi(programm, ziel)}>
            {TITEL[ziel.aufgabe]}
          </button>
        )}
        {onAbbruch && <button type="button" className="knopf" onClick={onAbbruch}>Doch die ganze Fassung</button>}
        <p className="hinweis">{wirkung}</p>
      </div>
      {fehlt && programm && (
        <p className="kasten">
          {dienst.demo ? `Aufrufe von ${MOTORNAME[programm]} brauchen die lokale Version. In dieser Demo sind sie abgeschaltet.` : `${MOTORNAME[programm]} wurde auf diesem Rechner nicht gefunden.`}{" "}
          <button type="button" className="textknopf" onClick={() => setzeMotor("zwischenablage")}>Zwischenablage nutzen</button>
        </p>
      )}
      {ki && (
        <p className="arbeit" role="status">
          <span className="puls" aria-hidden="true" />
          {MOTORNAME[ki.motor]} arbeitet: {TITEL[ki.ziel.aufgabe]}. Das kann einige Minuten dauern. <Laufzeit seit={ki.seit} />
        </p>
      )}
      {motor === "zwischenablage" && <Zwischenablage key={`${ziel.aufgabe}-${ziel.format}-${ziel.szeneId}`} ziel={ziel} onFertig={onAbbruch} />}
    </section>
  );
}
