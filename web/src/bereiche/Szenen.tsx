import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { dienst } from "@dienst";
import { startzeiten, szenenDauer, zeitmarke } from "../../../shared/dauer.ts";
import { pruefe } from "../../../shared/pruefung.ts";
import { leereSzene, teileSzene, verschiebe } from "../../../shared/szenen.ts";
import type { Bild, Szene } from "../../../shared/typen.ts";
import { neueId } from "../hilfen.ts";
import { useProjekt } from "../kontext.ts";
import { Auswahlfeld, Haken, Textfeld, Zahlenfeld } from "../teile/Felder.tsx";
import { KiPanel } from "../teile/KiPanel.tsx";
import { Zeitleiste } from "../teile/Zeitleiste.tsx";

// „Histologie“ steht zuletzt, damit man mit den Pfeiltasten nicht versehentlich darüber läuft.
const HERKUNFT: [Bild["herkunft"], string][] = [["schema", "Schema"], ["foto", "Foto"], ["sonstige", "Sonstige"], ["histologie", "Histologie"]];

function BildTeil({ szene, nummer, setze }: { szene: Szene; nummer: number; setze: (teil: Partial<Szene>) => void }) {
  const { projekt, format, speicher, melde, sage } = useProjekt();
  const [laedt, setzeLaedt] = useState(false);
  const { bild } = szene;
  const gesperrt = bild?.herkunft === "histologie" && bild.kiErzeugt;
  const setzeBild = (teil: Partial<Bild>) => bild && setze({ bild: { ...bild, ...teil } });

  const hochladen = async (datei: File | undefined) => {
    if (!datei) return;
    if (!["image/png", "image/jpeg"].includes(datei.type)) return melde(new Error("Erlaubt sind nur Bilder im Format PNG oder JPEG."));
    if (datei.size > 32 * 1024 * 1024) return melde(new Error("Das Bild ist größer als 32 MB."));
    setzeLaedt(true);
    try {
      speicher.uebernehme(await speicher.nachSpeichern(() => dienst.bild(projekt.id, format, szene.id, datei)));
      sage("Bild gespeichert. Ergänze Herkunft und Rechte.");
    } catch (e) {
      melde(e);
    } finally {
      setzeLaedt(false);
    }
  };

  return (
    <fieldset className="bildteil">
      <legend>Bild</legend>
      {bild && (
        <div className="bildangaben">
          <img src={dienst.medienUrl(projekt.id, bild.datei)} alt={`Bild zu Szene ${nummer}: ${szene.bildidee || "ohne Beschreibung"}`} loading="lazy" />
          <div>
            <Auswahlfeld label="Herkunft" wert={bild.herkunft} werte={HERKUNFT} gesperrt={gesperrt} setze={(herkunft) => setzeBild({ herkunft })} />
            <Textfeld label="Bildquelle" wert={bild.quelle} maxLength={2000} setze={(quelle) => setzeBild({ quelle })} />
            <Haken label="Mit KI erzeugt" wert={bild.kiErzeugt} gesperrt={gesperrt} setze={(kiErzeugt) => setzeBild({ kiErzeugt })} />
            <Haken label="Anonymisiert, auch in Metadaten und Beschriftung" wert={bild.anonymisiert} setze={(anonymisiert) => setzeBild({ anonymisiert })} />
            <Haken label="Bildrechte geklärt" wert={bild.rechteGeklaert} setze={(rechteGeklaert) => setzeBild({ rechteGeklaert })} />
            {gesperrt && <p className="kasten warn">KI-erzeugte Histologie ist gesperrt. Entferne das Bild oder lade ein anderes hoch.</p>}
          </div>
        </div>
      )}
      <div className="knopfreihe">
        <label className="knopf datei">
          {laedt ? "Wird geladen …" : bild ? "Bild ersetzen" : "Bild wählen"}
          <span className="nur-vorlesen"> für Szene {nummer}, PNG oder JPEG</span>
          <input type="file" accept="image/png,image/jpeg" disabled={laedt} onChange={(e) => { void hochladen(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {bild && <button type="button" className="knopf leise" onClick={() => setze({ bild: null })}>Bild entfernen</button>}
        <span className="hinweis">PNG oder JPEG, höchstens 32 MB</span>
      </div>
    </fieldset>
  );
}

type Tut = { schieben: (schritt: 1 | -1) => void; teilen: () => void; loeschen: () => void; neuErzeugen: () => void };

function Karte({ szene, stelle, anzahl, start, offen, tut }: { szene: Szene; stelle: number; anzahl: number; start: number; offen: string[]; tut: Tut }) {
  const { projekt, format, aendere, ki } = useProjekt();
  const nr = stelle + 1;
  const setze = (teil: Partial<Szene>) =>
    aendere((p) => ({ ...p, fassungen: { ...p.fassungen, [format]: { szenen: p.fassungen[format].szenen.map((s) => (s.id === szene.id ? { ...s, ...teil } : s)) } } }));
  const dauer = szenenDauer(szene, projekt.thema.sprache);
  const stumm = szene.sprechtext.trim() === "";
  const erzeugt = ki?.ziel.aufgabe === "szene" && ki.ziel.szeneId === szene.id;

  return (
    <li className={`szene ${szene.art}`} id={`szene-${szene.id}`} tabIndex={-1} data-testid="szene" data-szene-id={szene.id} aria-label={`Szene ${nr}`}>
      <div className="szene-kopf">
        <b className="nummer mono">{nr}</b>
        <span className="mono">{zeitmarke(start)}</span>
        <span className="mono" data-testid="szene-dauer">{dauer.toLocaleString("de-DE")} s</span>
        <Auswahlfeld label="Art" klasse="inline" wert={szene.art} werte={[["avatar", "Avatar"], ["bild", "Bild"]]} setze={(art) => setze({ art })} />
        <span className="knopfreihe ende">
          <button type="button" className="knopf leise" data-testid="szene-hoch" data-schieben={`${szene.id}-hoch`} disabled={stelle === 0} aria-label={`Szene ${nr} nach vorn`} onClick={() => tut.schieben(-1)}>↑</button>
          <button type="button" className="knopf leise" data-testid="szene-runter" data-schieben={`${szene.id}-runter`} disabled={stelle === anzahl - 1} aria-label={`Szene ${nr} nach hinten`} onClick={() => tut.schieben(1)}>↓</button>
          <button type="button" className="knopf leise" data-testid="szene-teilen" onClick={tut.teilen}>Teilen<span className="nur-vorlesen">: Szene {nr}</span></button>
          <button type="button" className="knopf leise" data-testid="szene-neu" disabled={ki !== null} onClick={tut.neuErzeugen}>{erzeugt ? "Wird erzeugt …" : "Neu erzeugen"}<span className="nur-vorlesen">: Szene {nr}</span></button>
          <button type="button" className="knopf leise" data-testid="szene-loeschen" onClick={tut.loeschen}>Löschen<span className="nur-vorlesen">: Szene {nr}</span></button>
        </span>
      </div>
      {offen.length > 0 && <ul className="szene-offen">{offen.map((t) => <li key={t}>{t}</li>)}</ul>}
      <div className="szene-inhalt">
        <div>
          <Textfeld klasse="sprechtext" label="Sprechtext" testid="szene-sprechtext" wert={szene.sprechtext} zeilen={4} setze={(sprechtext) => setze({ sprechtext })} hinweis={stumm && szene.art === "avatar" ? "Eine Avatarszene braucht Sprechtext, sonst nimmt HeyGen Studio sie nicht an." : undefined} />
          <BildTeilOderKnopf szene={szene} nummer={nr} setze={setze} />
        </div>
        <div>
          <Textfeld label="Einblendung" wert={szene.einblendung} maxLength={2000} setze={(einblendung) => setze({ einblendung })} />
          <Textfeld label="Regie" wert={szene.regie} zeilen={2} setze={(regie) => setze({ regie })} />
          <Textfeld label="Bildidee" wert={szene.bildidee} zeilen={2} setze={(bildidee) => setze({ bildidee })} />
          {szene.art === "bild" && stumm && <Zahlenfeld label="Standdauer" wert={szene.standdauer} min={1} max={300} einheit="Sekunden" setze={(n) => n !== null && setze({ standdauer: n })} hinweis="Zählt nur ohne Sprechtext." />}
        </div>
      </div>
    </li>
  );
}

/** Avatarszenen brauchen kein Bild. Ein vorhandenes bleibt sichtbar, weil die Prüfung es mitzählt. */
function BildTeilOderKnopf(props: { szene: Szene; nummer: number; setze: (teil: Partial<Szene>) => void }) {
  return props.szene.art === "bild" || props.szene.bild ? <BildTeil {...props} /> : null;
}

export function Szenen() {
  const { projekt, format, aendere, sage, melde, springe, motor, status, starteKi } = useProjekt();
  const { szenen } = projekt.fassungen[format];
  const [aktiv, setzeAktiv] = useState<string | null>(null);
  const [zielSzene, setzeZielSzene] = useState<string | null>(null);
  const fokus = useRef<{ id: string; richtung: "hoch" | "runter" } | null>(null);
  const starts = startzeiten(szenen, projekt.thema.sprache);
  const offen = useMemo(() => {
    const jeSzene = new Map<string, string[]>();
    for (const o of pruefe(projekt, format).offen) {
      if (!o.bezug || o.code.startsWith("aussage_")) continue;
      jeSzene.set(o.bezug, [...(jeSzene.get(o.bezug) ?? []), o.text.replace(/^Szene \d+: /, "")]);
    }
    return jeSzene;
  }, [projekt, format]);
  const setzeAlle = (fn: (s: Szene[]) => Szene[]) => aendere((p) => ({ ...p, fassungen: { ...p.fassungen, [format]: { szenen: fn(p.fassungen[format].szenen) } } }));

  // Beim Umsortieren verliert der Knopf den Fokus. Am Rand geht er auf den Gegenknopf.
  useLayoutEffect(() => {
    if (!fokus.current) return;
    const { id, richtung } = fokus.current;
    fokus.current = null;
    const knopf = (r: string) => document.querySelector<HTMLButtonElement>(`[data-schieben="${CSS.escape(`${id}-${r}`)}"]`);
    const erster = knopf(richtung);
    (erster?.disabled ? knopf(richtung === "hoch" ? "runter" : "hoch") : erster)?.focus();
  }, [szenen]);

  const hinzufuegen = () => {
    const id = neueId();
    setzeAlle((alle) => [...alle, leereSzene(id)]);
    setzeAktiv(id);
    springe("szenen", `szene-${id}`);
  };
  const tutFuer = (s: Szene, i: number): Tut => ({
    schieben: (schritt) => {
      fokus.current = { id: s.id, richtung: schritt === 1 ? "runter" : "hoch" };
      setzeAlle((alle) => { const von = alle.findIndex((x) => x.id === s.id); return verschiebe(alle, von, von + schritt); });
      setzeAktiv(s.id);
      sage(`Szene ist jetzt an Stelle ${i + 1 + schritt} von ${szenen.length}.`);
    },
    teilen: () => {
      const teile = teileSzene(s, neueId());
      if (!teile) return melde(new Error("Diese Szene lässt sich nicht teilen. Sie braucht mindestens zwei Wörter Sprechtext."));
      setzeAlle((alle) => alle.flatMap((x) => (x.id === s.id ? teile : [x])));
      sage(`Szene ${i + 1} geteilt.`);
    },
    loeschen: () => {
      setzeAlle((alle) => alle.filter((x) => x.id !== s.id));
      // Die Bilddatei wird mit der Szene gelöscht und kommt nicht zurück.
      sage(s.bild ? "Szene samt Bild gelöscht. Das Bild kommt beim Zurückholen nicht mit." : "Szene gelöscht.", () => setzeAlle((alle) => alle.toSpliced(i, 0, { ...s, bild: null })));
    },
    neuErzeugen: () => {
      if (motor !== "zwischenablage" && status?.[motor].verfuegbar) return void starteKi(motor, { aufgabe: "szene", format, szeneId: s.id });
      setzeZielSzene(s.id);
      springe("szenen", "ki");
    },
  });

  const zielStelle = szenen.findIndex((s) => s.id === zielSzene);
  const aufgabe = format === "youtube" ? "szenen" : "kurzfassung";
  const ersetzt = szenen.length > 0 ? ` Ersetzt die vorhandenen ${szenen.length} Szenen.` : "";

  return (
    <>
      <h1 className="nur-vorlesen">Szenen</h1>
      <Zeitleiste aktiv={aktiv} offen={new Set(offen.keys())} onWahl={(id) => { setzeAktiv(id); springe("szenen", `szene-${id}`); }} />
      {zielStelle >= 0 && zielSzene ? (
        <KiPanel ziel={{ aufgabe: "szene", format, szeneId: zielSzene }} wirkung={`Ersetzt den Text von Szene ${zielStelle + 1}. Das Bild bleibt.`} onAbbruch={() => setzeZielSzene(null)} />
      ) : (
        <KiPanel ziel={{ aufgabe, format, szeneId: null }} wirkung={(format === "youtube" ? "Teilt das Skript in Szenen auf." : "Kürzt die YouTube-Fassung auf 60 bis 90 Sekunden.") + ersetzt} />
      )}
      <ol className="szenen" onFocus={(e) => { const id = (e.target as HTMLElement).closest<HTMLElement>("[data-szene-id]")?.dataset["szeneId"]; if (id) setzeAktiv(id); }}>
        {szenen.map((s, i) => (
          <Karte key={s.id} szene={s} stelle={i} anzahl={szenen.length} start={starts[i] ?? 0} offen={offen.get(s.id) ?? []} tut={tutFuer(s, i)} />
        ))}
      </ol>
      <p><button type="button" className="knopf" data-testid="szene-hinzufuegen" onClick={hinzufuegen}>Szene hinzufügen</button></p>
    </>
  );
}
