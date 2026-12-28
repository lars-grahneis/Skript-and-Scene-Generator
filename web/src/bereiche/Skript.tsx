import { woerter } from "../../../shared/dauer.ts";
import { verschiebe } from "../../../shared/szenen.ts";
import type { Abschnitt, Aussage } from "../../../shared/typen.ts";
import { neueId } from "../hilfen.ts";
import { useProjekt } from "../kontext.ts";
import { Auswahlfeld, Textfeld } from "../teile/Felder.tsx";
import { KiPanel } from "../teile/KiPanel.tsx";

const TYPEN: [Abschnitt["typ"], string][] = [
  ["lernziel", "Lernziel"], ["einstieg", "Einstieg"], ["kernkonzept", "Kernkonzept"], ["klinikbezug", "Klinikbezug"], ["fehler", "Typische Fehler"], ["abruffrage", "Abruffrage"], ["fazit", "Fazit"],
];

function AussageKarte({ aussage, nummer }: { aussage: Aussage; nummer: number }) {
  const { projekt, aendere, sage } = useProjekt();
  const setze = (teil: Partial<Aussage>) => aendere((p) => ({ ...p, aussagen: p.aussagen.map((a) => (a.id === aussage.id ? { ...a, ...teil } : a)) }));
  const belegt = projekt.quellen.some((q) => aussage.quellenIds.includes(q.id));
  const loeschen = () => {
    aendere((p) => ({ ...p, aussagen: p.aussagen.filter((a) => a.id !== aussage.id) }));
    sage("Aussage gelöscht.", () => aendere((p) => ({ ...p, aussagen: p.aussagen.toSpliced(nummer - 1, 0, { ...aussage, geprueft: false }) })));
  };
  return (
    <li className="eintrag" data-testid="aussage" data-aussage-id={aussage.id} aria-label={`Aussage ${nummer}`}>
      <div className="eintrag-kopf">
        <b className="nummer mono">A{nummer}</b>
        {!belegt && <span className="marke-offen" data-testid="ohne-beleg">Ohne Beleg</span>}
        <span className="hinweis">{aussage.geprueft ? "Geprüft" : "Noch nicht geprüft"}</span>
        <button type="button" className="knopf leise ende" onClick={loeschen}>Löschen<span className="nur-vorlesen">: Aussage {nummer}</span></button>
      </div>
      <Textfeld id={`aussage-${aussage.id}`} label="Aussage" wert={aussage.text} zeilen={2} setze={(text) => setze({ text })} />
      <fieldset className="belege">
        <legend>Belegt durch</legend>
        {projekt.quellen.length === 0 && <p className="hinweis">Lege zuerst eine Quelle an.</p>}
        {projekt.quellen.map((q, i) => (
          <label key={q.id} className="beleg" title={q.titel}>
            <input
              type="checkbox" checked={aussage.quellenIds.includes(q.id)}
              onChange={(e) => setze({ quellenIds: e.target.checked ? [...aussage.quellenIds, q.id] : aussage.quellenIds.filter((x) => x !== q.id) })}
            />
            <span><b className="mono">Q{i + 1}</b> {q.titel || "Ohne Titel"}</span>
          </label>
        ))}
      </fieldset>
    </li>
  );
}

export function Skript() {
  const { projekt, aendere, sage, format, springe } = useProjekt();
  const { abschnitte } = projekt.skript;
  const setzeAlle = (fn: (a: Abschnitt[]) => Abschnitt[]) => aendere((p) => ({ ...p, skript: { abschnitte: fn(p.skript.abschnitte) } }));
  const setze = (id: string, teil: Partial<Abschnitt>) => setzeAlle((alle) => alle.map((a) => (a.id === id ? { ...a, ...teil } : a)));
  const summe = abschnitte.reduce((n, a) => n + woerter(a.text), 0);

  const neuerAbschnitt = () => {
    const id = neueId();
    setzeAlle((alle) => [...alle, { id, typ: alle.length === 0 ? "lernziel" : "kernkonzept", text: "" }]);
    springe("skript", `abschnitt-${id}`);
  };
  const neueAussage = () => {
    const id = neueId();
    aendere((p) => ({ ...p, aussagen: [...p.aussagen, { id, text: "", quellenIds: [], geprueft: false }] }));
    springe("skript", `aussage-${id}`);
  };
  const loesche = (a: Abschnitt, stelle: number) => {
    setzeAlle((alle) => alle.filter((x) => x.id !== a.id));
    sage("Abschnitt gelöscht.", () => setzeAlle((alle) => alle.toSpliced(stelle, 0, a)));
  };

  return (
    <>
      <h1>Skript</h1>
      <p className="vorspann">Der Text in Abschnitten, dazu jede prüfbare Fachaussage mit ihrem Beleg. Beides lässt sich frei bearbeiten.</p>
      <KiPanel ziel={{ aufgabe: "skript", format, szeneId: null }} wirkung={abschnitte.length || projekt.aussagen.length ? "Ersetzt das vorhandene Skript und alle Aussagen." : "Schreibt Abschnitte und Aussagen aus Thema und Quellen."} />
      <div className="spalten">
        <section aria-labelledby="abschnitte">
          <h2 id="abschnitte">Abschnitte <span className="hinweis">{summe} Wörter</span></h2>
          {abschnitte.length === 0 && <p className="leer">Noch kein Abschnitt.</p>}
          <ol className="eintraege">
            {abschnitte.map((a, i) => (
              <li key={a.id} className="eintrag" data-testid="abschnitt" data-typ={a.typ} aria-label={`Abschnitt ${i + 1}`}>
                <div className="eintrag-kopf">
                  <Auswahlfeld label="Typ" klasse="inline" wert={a.typ} werte={TYPEN} setze={(typ) => setze(a.id, { typ })} />
                  <span className="knopfreihe ende">
                    <button type="button" className="knopf leise" disabled={i === 0} aria-label={`Abschnitt ${i + 1} nach vorn`} onClick={() => setzeAlle((alle) => verschiebe(alle, i, i - 1))}>↑</button>
                    <button type="button" className="knopf leise" disabled={i === abschnitte.length - 1} aria-label={`Abschnitt ${i + 1} nach hinten`} onClick={() => setzeAlle((alle) => verschiebe(alle, i, i + 1))}>↓</button>
                    <button type="button" className="knopf leise" onClick={() => loesche(a, i)}>Löschen<span className="nur-vorlesen">: Abschnitt {i + 1}</span></button>
                  </span>
                </div>
                <Textfeld id={`abschnitt-${a.id}`} label="Text" wert={a.text} zeilen={3} setze={(text) => setze(a.id, { text })} />
              </li>
            ))}
          </ol>
          <p><button type="button" className="knopf" onClick={neuerAbschnitt}>Abschnitt hinzufügen</button></p>
        </section>
        <section aria-labelledby="aussagen">
          <h2 id="aussagen">Fachaussagen <span className="hinweis">{projekt.aussagen.length}</span></h2>
          {projekt.aussagen.length === 0 && <p className="leer">Noch keine Aussage. Halte hier jede Angabe fest, die sich nachschlagen lässt.</p>}
          <ol className="eintraege">{projekt.aussagen.map((a, i) => <AussageKarte key={a.id} aussage={a} nummer={i + 1} />)}</ol>
          <p><button type="button" className="knopf" onClick={neueAussage}>Aussage hinzufügen</button></p>
        </section>
      </div>
    </>
  );
}
