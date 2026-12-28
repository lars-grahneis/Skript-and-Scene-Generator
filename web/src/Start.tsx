import { useEffect, useState, type FormEvent } from "react";
import { dienst } from "@dienst";
import type { ProjektKurz } from "../../shared/typen.ts";
import { DesignUmschalter, Fuss } from "./App.tsx";
import { datum, nachricht } from "./hilfen.ts";
import { adresse } from "./route.ts";

export function Start() {
  const [projekte, setzeProjekte] = useState<ProjektKurz[] | null>(null);
  const [titel, setzeTitel] = useState("");
  const [fehler, setzeFehler] = useState("");
  const [laeuft, setzeLaeuft] = useState(false);
  const [loeschen, setzeLoeschen] = useState<string | null>(null);

  const lade = () => dienst.liste().then(setzeProjekte, (e) => setzeFehler(nachricht(e)));
  useEffect(() => {
    document.title = "Avatorium";
    void lade();
  }, []);

  const anlegen = async (e: FormEvent) => {
    e.preventDefault();
    if (!titel.trim()) return setzeFehler("Gib dem Projekt zuerst einen Titel.");
    setzeLaeuft(true);
    try {
      location.hash = adresse((await dienst.anlegen(titel.trim())).id, "thema");
    } catch (f) {
      setzeFehler(nachricht(f));
      setzeLaeuft(false);
    }
  };
  const entferne = async (id: string) => {
    try {
      await dienst.loeschen(id);
      setzeLoeschen(null);
      await lade();
    } catch (f) {
      setzeFehler(nachricht(f));
    }
  };

  return (
    <div className="start">
      <header className="kopf">
        <a className="marke" href="#/">Avatorium</a>
        <span className="kopf-rechts">
          <span className="speicherstatus" data-testid="speicherstatus" data-status="gespeichert">{dienst.demo ? "Nur in diesem Tab" : "Alles gespeichert"}</span>
          <DesignUmschalter />
        </span>
      </header>
      <main>
        <h1>Vom Lehrthema zum geprüften Video</h1>
        <p className="vorspann">Skript, Belege und Szenen entstehen hier. An HeyGen geht erst etwas, wenn du jede Fachaussage geprüft hast.</p>
        {fehler && <p className="meldung" role="alert" data-testid="fehlermeldung">{fehler}</p>}
        <form className="neu" onSubmit={(e) => void anlegen(e)}>
          <label htmlFor="neuer-titel">Titel des neuen Videos</label>
          <div>
            <input id="neuer-titel" data-testid="projekt-neu-titel" value={titel} maxLength={200} autoComplete="off" onChange={(e) => setzeTitel(e.target.value)} />
            <button type="submit" className="knopf haupt" data-testid="projekt-neu" disabled={laeuft}>Projekt anlegen</button>
          </div>
        </form>
        <h2>Projekte</h2>
        {projekte === null && !fehler && <p role="status">Projekte werden geladen …</p>}
        {projekte?.length === 0 && <p className="leer">Noch kein Projekt. Mit einem Titel oben geht es los.</p>}
        <ul className="projekte">
          {projekte?.map((p) => (
            <li key={p.id}>
              <a href={adresse(p.id, "thema")} data-testid="projekt-karte">
                <strong>{p.titel}</strong>
                <span>Geändert {datum(p.aktualisiertAm)}</span>
              </a>
              {loeschen === p.id ? (
                <span className="nachfrage">
                  <button type="button" className="knopf gefahr" autoFocus onClick={() => void entferne(p.id)}>Endgültig löschen</button>
                  <button type="button" className="knopf" onClick={() => setzeLoeschen(null)}>Behalten</button>
                </span>
              ) : (
                <button type="button" className="knopf leise" onClick={() => setzeLoeschen(p.id)}>Löschen<span className="nur-vorlesen">: {p.titel}</span></button>
              )}
            </li>
          ))}
        </ul>
      </main>
      <Fuss />
    </div>
  );
}
