import { useMemo } from "react";
import { pruefe } from "../../../shared/pruefung.ts";
import { FORMATE, type OffenerPunkt } from "../../../shared/typen.ts";
import { useProjekt } from "../kontext.ts";
import { Haken } from "../teile/Felder.tsx";
import { Zeitleiste } from "../teile/Zeitleiste.tsx";
import { QuellenLink } from "./Quellen.tsx";

export function Pruefung() {
  const { projekt, format, aendere, springe } = useProjekt();
  const { offen, freigegeben } = useMemo(() => pruefe(projekt, format), [projekt, format]);
  const szenenOffen = useMemo(() => new Set(projekt.fassungen[format].szenen.map((s) => s.id).filter((id) => offen.some((o) => o.bezug === id))), [projekt, format, offen]);
  const setze = (teil: Partial<typeof projekt.pruefung>) => aendere((p) => ({ ...p, pruefung: { ...p.pruefung, ...teil } }));

  const oeffne = (o: OffenerPunkt) => {
    switch (o.code) {
      case "keine_szenen": return springe("szenen", "ki");
      case "aussage_ohne_beleg": return springe("skript", `aussage-${o.bezug}`);
      case "aussage_ungeprueft": return springe("pruefung", `pruefen-${o.bezug}`);
      case "patientenbezug_offen": return springe("pruefung", "kein-patientenbezug");
      case "wortlaut_offen": return springe("pruefung", "wortlaut-gelesen");
      default: return springe("szenen", `szene-${o.bezug}`);
    }
  };

  return (
    <>
      <h1 className="nur-vorlesen">Prüfung</h1>
      <Zeitleiste offen={szenenOffen} onWahl={(id) => springe("szenen", `szene-${id}`)} />
      <p className={`freigabe ${freigegeben ? "frei" : "zu"}`} role="status" data-testid="freigabe-status" data-freigegeben={freigegeben}>
        <strong>{freigegeben ? "Freigegeben" : "Gesperrt"}</strong>
        <span>{freigegeben ? "Diese Fassung darf an HeyGen gehen." : `${offen.length === 1 ? "Ein Punkt ist" : `${offen.length} Punkte sind`} offen. So lange geht nichts an HeyGen.`}</span>
        {freigegeben && <button type="button" className="knopf haupt" onClick={() => springe("video")}>Weiter zum Video</button>}
      </p>
      <div className="spalten pruefspalten">
        <section aria-labelledby="p-aussagen">
          <h2 id="p-aussagen">Fachaussagen</h2>
          <p className="hinweis">Lies die Quelle und hake dann die Aussage ab. Ändert sich Text oder Beleg, verfällt der Haken.</p>
          {projekt.aussagen.length === 0 && <p className="leer">Im Skript steht noch keine Fachaussage.</p>}
          <ol className="pruefliste">
            {projekt.aussagen.map((a, i) => {
              const quellen = projekt.quellen.filter((q) => a.quellenIds.includes(q.id));
              return (
                <li key={a.id}>
                  <Haken id={`pruefen-${a.id}`} testid="aussage-pruefen" beschreibung={`belege-${a.id}`} wert={a.geprueft} label={a.text || `Aussage ${i + 1} ohne Text`}
                    setze={(geprueft) => aendere((p) => ({ ...p, aussagen: p.aussagen.map((x) => (x.id === a.id ? { ...x, geprueft } : x)) }))} />
                  <ul id={`belege-${a.id}`}>
                    {quellen.map((q) => <li key={q.id}><QuellenLink quelle={q}>{q.titel || "Quelle ohne Titel"}</QuellenLink></li>)}
                    {quellen.length === 0 && <li className="fehlt">Kein Beleg. <button type="button" className="textknopf" onClick={() => springe("skript", `aussage-${a.id}`)}>Beleg zuordnen</button></li>}
                  </ul>
                </li>
              );
            })}
          </ol>
          <h2>Gesamtes Projekt</h2>
          <div className="pruefliste">
            <Haken id="kein-patientenbezug" testid="kein-patientenbezug" wert={projekt.pruefung.keinPatientenbezug} setze={(keinPatientenbezug) => setze({ keinPatientenbezug })}
              label="Nichts in Text, Bildern und Notizen lässt auf einzelne Patienten schließen." />
            <Haken id="wortlaut-gelesen" testid="wortlaut-gelesen" wert={projekt.pruefung.wortlautGelesen} setze={(wortlautGelesen) => setze({ wortlautGelesen })}
              label="Ich habe den Wortlaut beider Fassungen vollständig gelesen." />
          </div>
          <details className="wortlaut">
            <summary>Wortlaut beider Fassungen lesen</summary>
            {FORMATE.map((f) => (
              <div key={f}>
                <h3>{f === "youtube" ? "YouTube" : "LinkedIn"}</h3>
                <ol>
                  {projekt.fassungen[f].szenen.map((s) => (
                    <li key={s.id}>
                      <p>{s.sprechtext || "(ohne Sprechtext)"}</p>
                      {s.einblendung && <p className="hinweis">Einblendung: {s.einblendung}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </details>
        </section>
        <section aria-labelledby="p-offen">
          <h2 id="p-offen">Offene Punkte</h2>
          {offen.length === 0 && <p className="leer">Keine.</p>}
          <ul className="offen">
            {offen.map((o) => (
              <li key={`${o.code}-${o.bezug}`}>
                <button type="button" data-testid="offener-punkt" data-code={o.code} onClick={() => oeffne(o)}>{o.text}</button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
