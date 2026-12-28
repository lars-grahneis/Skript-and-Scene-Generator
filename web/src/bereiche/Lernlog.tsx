import { useState, type FormEvent } from "react";
import { FORMATE, type Format, type LernlogEintrag, type Projekt } from "../../../shared/typen.ts";
import { datum, neueId } from "../hilfen.ts";
import { useProjekt } from "../kontext.ts";
import { Auswahlfeld, Textfeld, Zahlenfeld } from "../teile/Felder.tsx";

type Entwurf = Omit<LernlogEintrag, "id" | "datum">;
const NAME: Record<Format, string> = { youtube: "YouTube", linkedin: "LinkedIn" };

const letzterRender = (p: Projekt, format: Format) =>
  p.renders.filter((r) => r.status === "fertig" && r.format === format).sort((a, b) => a.gestartetAm.localeCompare(b.gestartetAm)).at(-1);

function vorschlag(p: Projekt, format: Format): Entwurf {
  const r = letzterRender(p, format);
  return { format, kostenUsd: r?.kostenGeschaetztUsd ?? null, dauerGeschaetzt: r?.dauerGeschaetzt ?? null, dauerEcht: r?.dauerEcht ?? null, zuschauerbindungProzent: null, erkenntnis: "" };
}

const zahl = (n: number | null, einheit: string) => (n === null ? "–" : `${n.toLocaleString("de-DE")} ${einheit}`);

export function Lernlog() {
  const { projekt, aendere, format, sage } = useProjekt();
  const [e, setzeEntwurf] = useState<Entwurf>(() => vorschlag(projekt, FORMATE.find((f) => f === format && letzterRender(projekt, f)) ?? FORMATE.find((f) => letzterRender(projekt, f)) ?? format));
  const [runde, setzeRunde] = useState(0);
  const [fehlt, setzeFehlt] = useState(false);
  const setze = (teil: Partial<Entwurf>) => setzeEntwurf((alt) => ({ ...alt, ...teil }));

  const speichern = (ev: FormEvent) => {
    ev.preventDefault();
    if (!e.erkenntnis.trim()) {
      setzeFehlt(true);
      document.getElementById("erkenntnis")?.focus();
      return;
    }
    aendere((p) => ({ ...p, lernlog: [{ id: neueId(), datum: new Date().toISOString(), ...e }, ...p.lernlog] }));
    setzeEntwurf(vorschlag(projekt, e.format));
    setzeRunde((n) => n + 1);
    setzeFehlt(false);
    sage("Eintrag gespeichert.");
  };
  const loesche = (eintrag: LernlogEintrag, i: number) => {
    aendere((p) => ({ ...p, lernlog: p.lernlog.filter((x) => x.id !== eintrag.id) }));
    sage("Eintrag gelöscht.", () => aendere((p) => ({ ...p, lernlog: p.lernlog.toSpliced(i, 0, eintrag) })));
  };

  return (
    <div className="spalten">
      <section aria-labelledby="ll-neu">
        <h1 id="ll-neu">Lernlog</h1>
        <p className="vorspann">Halte nach jedem Video eine Erkenntnis fest, die das nächste besser macht.</p>
        <form onSubmit={speichern} key={runde}>
          <Textfeld id="erkenntnis" label="Eine Erkenntnis" testid="lernlog-erkenntnis" wert={e.erkenntnis} zeilen={3} maxLength={5000} setze={(erkenntnis) => { setze({ erkenntnis }); setzeFehlt(false); }} hinweis={fehlt ? <span className="fehlt">Schreibe eine Erkenntnis auf, sonst lässt sich der Eintrag nicht speichern.</span> : "Pflichtfeld"} />
          <div className="raster" key={e.format}>
            <Auswahlfeld label="Fassung" wert={e.format} werte={FORMATE.map((f) => [f, NAME[f]] as const)} setze={(f) => setzeEntwurf({ ...vorschlag(projekt, f), erkenntnis: e.erkenntnis })} />
            <Zahlenfeld label="Zuschauerbindung" wert={e.zuschauerbindungProzent} min={0} max={100} einheit="%" leerErlaubt setze={(n) => setze({ zuschauerbindungProzent: n })} />
            <Zahlenfeld label="Dauer geschätzt" wert={e.dauerGeschaetzt} min={0} einheit="s" leerErlaubt setze={(n) => setze({ dauerGeschaetzt: n })} />
            <Zahlenfeld label="Dauer echt" wert={e.dauerEcht} min={0} einheit="s" leerErlaubt setze={(n) => setze({ dauerEcht: n })} />
            <Zahlenfeld label="Kosten" wert={e.kostenUsd} min={0} einheit="US-Dollar" leerErlaubt setze={(n) => setze({ kostenUsd: n })} />
          </div>
          <p className="hinweis">{letzterRender(projekt, e.format) ? "Dauer und Kosten stammen aus dem letzten fertigen Render, die Kosten sind geschätzt." : "Für diese Fassung gibt es noch keinen fertigen Render."}</p>
          <button type="submit" className="knopf haupt" data-testid="lernlog-speichern">Eintrag speichern</button>
        </form>
      </section>
      <section aria-labelledby="ll-liste">
        <h2 id="ll-liste">Bisherige Einträge</h2>
        {projekt.lernlog.length === 0 && <p className="leer">Noch kein Eintrag.</p>}
        <ol className="eintraege">
          {projekt.lernlog.map((l, i) => (
            <li key={l.id} className="eintrag" data-testid="lernlog-eintrag">
              <div className="eintrag-kopf">
                <span>{datum(l.datum)} · {NAME[l.format]}</span>
                <button type="button" className="knopf leise ende" onClick={() => loesche(l, i)}>Löschen<span className="nur-vorlesen">: Eintrag vom {datum(l.datum)}</span></button>
              </div>
              <p className="erkenntnis">{l.erkenntnis}</p>
              <dl className="werte">
                <div><dt>Geschätzt</dt><dd>{zahl(l.dauerGeschaetzt, "s")}</dd></div>
                <div><dt>Echt</dt><dd>{zahl(l.dauerEcht, "s")}</dd></div>
                <div><dt>Kosten</dt><dd>{zahl(l.kostenUsd, "US-Dollar")}</dd></div>
                <div><dt>Bindung</dt><dd>{zahl(l.zuschauerbindungProzent, "%")}</dd></div>
              </dl>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
