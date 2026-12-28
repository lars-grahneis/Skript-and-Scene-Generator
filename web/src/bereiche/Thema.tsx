import { SPRECHTEMPO } from "../../../shared/dauer.ts";
import type { Thema as ThemaTyp } from "../../../shared/typen.ts";
import { useProjekt } from "../kontext.ts";
import { Auswahlfeld, Textfeld, Zahlenfeld } from "../teile/Felder.tsx";

export function Thema() {
  const { projekt, aendere, springe } = useProjekt();
  const { thema } = projekt;
  const setze = (teil: Partial<ThemaTyp>) => aendere((p) => ({ ...p, thema: { ...p.thema, ...teil } }));
  return (
    <div className="schmal">
      <h1>Thema</h1>
      <p className="vorspann">Diese Angaben stehen in jedem KI-Auftrag. Je genauer das Lernziel, desto brauchbarer das Skript.</p>
      <Textfeld label="Titel" testid="feld-titel" wert={thema.titel} maxLength={200} setze={(titel) => setze({ titel })} hinweis={thema.titel.length > 100 ? `${thema.titel.length} Zeichen. Kürze den Titel vor dem Hochladen, YouTube nimmt höchstens 100 Zeichen an.` : undefined} />
      <Textfeld label="Lernziel" testid="feld-lernziel" wert={thema.lernziel} zeilen={2} maxLength={2000} setze={(lernziel) => setze({ lernziel })} hinweis="Genau eines, zum Beispiel: Nach diesem Video kannst du …" />
      <Textfeld label="Zielgruppe" testid="feld-zielgruppe" wert={thema.zielgruppe} maxLength={2000} setze={(zielgruppe) => setze({ zielgruppe })} />
      <div className="reihe">
        <Auswahlfeld label="Sprache des Videos" testid="feld-sprache" wert={thema.sprache} setze={(sprache) => setze({ sprache })} werte={[["de", "Deutsch"], ["en", "Englisch"]]} />
        <Zahlenfeld label="Zieldauer (YouTube)" testid="feld-zielminuten" wert={thema.zielminuten} min={4} max={8} einheit="Minuten" setze={(n) => n !== null && setze({ zielminuten: n })} hinweis={`4 bis 8 Minuten, rund ${Math.round(thema.zielminuten * SPRECHTEMPO[thema.sprache])} Wörter`} />
      </div>
      <Textfeld label="Notizen für die KI" testid="feld-notizen" wert={thema.notizen} zeilen={5} setze={(notizen) => setze({ notizen })} hinweis="Schwerpunkte, Beispiele, Dinge zum Weglassen. Keine Patientendaten." />
      <p><button type="button" className="knopf haupt" onClick={() => springe("quellen")}>Weiter zu den Quellen</button></p>
    </div>
  );
}
