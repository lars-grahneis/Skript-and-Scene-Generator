import { istWebadresse } from "../../../shared/schema.ts";
import type { Quelle } from "../../../shared/typen.ts";
import { neueId } from "../hilfen.ts";
import { useProjekt } from "../kontext.ts";
import { Adressfeld, Auswahlfeld, Haken, Textfeld } from "../teile/Felder.tsx";
import { KiPanel } from "../teile/KiPanel.tsx";

const ARTEN: [Quelle["art"], string][] = [["leitlinie", "Leitlinie"], ["artikel", "Artikel"], ["buch", "Buch"], ["web", "Webseite"], ["sonstige", "Sonstige"]];

export function QuellenLink({ quelle, testid, children }: { quelle: Quelle; testid?: string; children: React.ReactNode }) {
  if (!istWebadresse(quelle.url)) return <span className="ohne-link">{children} (ohne Link)</span>;
  return <a href={quelle.url} target="_blank" rel="noopener noreferrer" data-testid={testid}>{children}<span className="nur-vorlesen"> (öffnet neuen Tab)</span></a>;
}

export function Quellen() {
  const { projekt, aendere, sage, format, springe } = useProjekt();
  const setze = (id: string, teil: Partial<Quelle>) => aendere((p) => ({ ...p, quellen: p.quellen.map((q) => (q.id === id ? { ...q, ...teil } : q)) }));

  const hinzufuegen = () => {
    const id = neueId();
    aendere((p) => ({ ...p, quellen: [...p.quellen, { id, titel: "", art: "artikel", registernummer: "", stand: "", url: "", geprueft: false }] }));
    springe("quellen", `quelle-${id}-titel`);
  };
  const loeschen = (quelle: Quelle, stelle: number) => {
    const betroffen = new Set(projekt.aussagen.filter((a) => a.quellenIds.includes(quelle.id)).map((a) => a.id));
    aendere((p) => ({
      ...p,
      quellen: p.quellen.filter((q) => q.id !== quelle.id),
      aussagen: p.aussagen.map((a) => (betroffen.has(a.id) ? { ...a, quellenIds: a.quellenIds.filter((x) => x !== quelle.id) } : a)),
    }));
    sage(betroffen.size ? `Quelle gelöscht. ${betroffen.size === 1 ? "Eine Aussage ist" : `${betroffen.size} Aussagen sind`} neu zu prüfen.` : "Quelle gelöscht.", () =>
      aendere((p) => ({
        ...p,
        quellen: p.quellen.toSpliced(stelle, 0, { ...quelle, geprueft: false }),
        aussagen: p.aussagen.map((a) => (betroffen.has(a.id) ? { ...a, quellenIds: [...a.quellenIds, quelle.id] } : a)),
      })),
    );
  };

  return (
    <>
      <h1>Quellen</h1>
      <p className="vorspann">Öffne jede Quelle selbst, bevor du sie bestätigst. Vorschläge der KI gelten immer als ungeprüft.</p>
      <KiPanel ziel={{ aufgabe: "quellen", format, szeneId: null }} wirkung="Neue Quellen kommen zur Liste dazu. Doppelte Adressen werden übersprungen." />
      {projekt.quellen.length === 0 && <p className="leer">Noch keine Quelle.</p>}
      <ol className="eintraege">
        {projekt.quellen.map((q, i) => (
          <li key={q.id} className="eintrag" data-testid="quelle" aria-label={`Quelle ${i + 1}`}>
            <div className="eintrag-kopf">
              <b className="nummer mono">Q{i + 1}</b>
              <QuellenLink quelle={q} testid="quelle-link">Quelle öffnen</QuellenLink>
              <Haken label="Geöffnet und bestätigt" wert={q.geprueft} setze={(geprueft) => setze(q.id, { geprueft })} />
              <button type="button" className="knopf leise ende" onClick={() => loeschen(q, i)}>Löschen<span className="nur-vorlesen">: Quelle {i + 1}</span></button>
            </div>
            <div className="raster">
              <Textfeld klasse="breit" id={`quelle-${q.id}-titel`} label="Titel" wert={q.titel} zeilen={1} maxLength={2000} setze={(titel) => setze(q.id, { titel })} />
              <Auswahlfeld label="Art" wert={q.art} werte={ARTEN} setze={(art) => setze(q.id, { art })} />
              <Textfeld label="Registernummer oder DOI" wert={q.registernummer} maxLength={2000} setze={(registernummer) => setze(q.id, { registernummer })} />
              <Textfeld label="Stand" wert={q.stand} maxLength={2000} platzhalter="2025-06" setze={(stand) => setze(q.id, { stand })} />
              <Adressfeld label="Adresse" wert={q.url} setze={(url) => setze(q.id, { url })} />
            </div>
          </li>
        ))}
      </ol>
      <p><button type="button" className="knopf" data-testid="quelle-hinzufuegen" onClick={hinzufuegen}>Quelle hinzufügen</button></p>
    </>
  );
}
