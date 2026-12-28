import { useEffect, useMemo, useState } from "react";
import { dienst } from "@dienst";
import { zeitmarke } from "../../../shared/dauer.ts";
import { AppFehler } from "../../../shared/fehler.ts";
import { pruefe } from "../../../shared/pruefung.ts";
import type { Avatar, Paket, Render, Sprache, Stimme, Vorschau, Weg } from "../../../shared/typen.ts";
import { datum, nachricht, preis } from "../hilfen.ts";
import { useProjekt } from "../kontext.ts";
import { Kopieren } from "../teile/Kopieren.tsx";
import { Zeitleiste } from "../teile/Zeitleiste.tsx";

const ABFRAGE_MS = 10_000;
const NUR_LOKAL = "HeyGen-Aufrufe brauchen die lokale Version. In dieser Demo sind sie abgeschaltet.";

const STATUS: Record<Render["status"], string> = { gesendet: "Gesendet", laeuft: "Läuft", fertig: "Fertig", fehlgeschlagen: "Fehlgeschlagen", unklar: "Ausgang unklar" };

/** Lädt etwas vom Dienst, sobald `schluessel` gesetzt ist, und erneut, wenn er sich ändert. */
function useGeladen<T>(schluessel: string | null, lade: () => Promise<T>): { wert: T | null; fehler: string } {
  const [stand, setze] = useState<{ schluessel: string; wert: T | null; fehler: string } | null>(null);
  useEffect(() => {
    if (schluessel === null) return;
    let aktuell = true;
    lade().then((wert) => aktuell && setze({ schluessel, wert, fehler: "" }), (e) => aktuell && setze({ schluessel, wert: null, fehler: nachricht(e) }));
    return () => { aktuell = false; };
  // `lade` entsteht bei jedem Zeichnen neu, maßgeblich ist der Schlüssel.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel]);
  return stand && stand.schluessel === schluessel ? stand : { wert: null, fehler: "" };
}

function PromptTeil({ frei }: { frei: boolean }) {
  const { projekt, format, speicher } = useProjekt();
  const { wert, fehler } = useGeladen(frei ? `${projekt.revision}-${format}` : null, () => speicher.nachSpeichern(() => dienst.heygenPrompt(projekt.id, format)));
  return (
    <section className="tafel" aria-labelledby="v-prompt">
      <h2 id="v-prompt">1. Prompt selbst einfügen</h2>
      <p>Ohne Schlüssel und ohne Kosten aus dieser App: Kopiere den Prompt in den Video Agent auf der HeyGen-Website und wähle dort deinen Avatar.</p>
      {fehler && <p className="fehlt" role="alert">{fehler}</p>}
      <label htmlFor="heygen-prompt" className="nur-vorlesen">Prompt für HeyGen</label>
      <textarea id="heygen-prompt" data-testid="heygen-prompt" readOnly rows={8} value={wert ?? ""} placeholder={frei ? "" : "Erscheint nach der Freigabe."} />
      <Kopieren text={wert ?? ""} name="Prompt kopieren" testid="prompt-kopieren" />
    </section>
  );
}

function AvatarWahl({ schluesselDa }: { schluesselDa: boolean }) {
  const { projekt, aendere } = useProjekt();
  const { avatarId, stimmeId } = projekt.heygen;
  const sprache: Sprache = projekt.thema.sprache;
  const [runde, setzeRunde] = useState(0);
  const avatare = useGeladen<Avatar[]>(schluesselDa ? `a${runde}` : null, dienst.avatare);
  const stimmen = useGeladen<Stimme[]>(schluesselDa ? `s${runde}-${sprache}` : null, () => dienst.stimmen(sprache));
  const setze = (teil: Partial<typeof projekt.heygen>) => aendere((p) => ({ ...p, heygen: { ...p.heygen, ...teil } }));
  const avatar = avatare.wert?.find((a) => a.id === avatarId);
  const fremd = (id: string, bekannt: boolean) => id && !bekannt && <option value={id}>{id} (nicht in der Liste)</option>;
  const fehler = avatare.fehler || stimmen.fehler;
  const gruppe = (eigene: boolean) => stimmen.wert?.filter((s) => s.eigene === eigene).map((s) => <option key={s.id} value={s.id}>{s.name}{s.modus === "professional" ? " (professionell)" : ""}</option>);
  return (
    <>
      <div className="avatarwahl">
        {avatar?.vorschaubild && /^https:\/\//.test(avatar.vorschaubild) && <img src={avatar.vorschaubild} alt="" referrerPolicy="no-referrer" key={avatar.id} onError={(e) => { e.currentTarget.hidden = true; }} />}
        <div className="feld">
          <label htmlFor="avatar">Avatar</label>
          <select id="avatar" data-testid="avatar" value={avatarId} disabled={!schluesselDa} onChange={(e) => {
            const neu = avatare.wert?.find((a) => a.id === e.target.value);
            setze({ avatarId: e.target.value, ...(!stimmeId && neu?.standardstimme ? { stimmeId: neu.standardstimme } : {}) });
          }}>
            <option value="">{schluesselDa && !avatare.wert && !fehler ? "Wird geladen …" : "Bitte wählen"}</option>
            {fremd(avatarId, avatar !== undefined)}
            {avatare.wert?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div className="feld">
          <label htmlFor="stimme">Stimme</label>
          <select id="stimme" data-testid="stimme" value={stimmeId} disabled={!schluesselDa} onChange={(e) => setze({ stimmeId: e.target.value })}>
            <option value="">{schluesselDa && !stimmen.wert && !fehler ? "Wird geladen …" : "Bitte wählen"}</option>
            {fremd(stimmeId, stimmen.wert?.some((s) => s.id === stimmeId) ?? false)}
            <optgroup label="Eigene">{gruppe(true)}</optgroup>
            <optgroup label={`Öffentlich, ${sprache === "de" ? "Deutsch" : "Englisch"}`}>{gruppe(false)}</optgroup>
          </select>
        </div>
      </div>
      {avatare.wert?.length === 0 && <p className="hinweis">In deinem HeyGen-Konto ist noch kein fertiger eigener Avatar. Die Anleitung steht in docs/avatar-anlegen.md.</p>}
      {fehler && <p className="fehlt" role="alert">{fehler} <button type="button" className="textknopf" onClick={() => setzeRunde((n) => n + 1)}>Erneut laden</button></p>}
    </>
  );
}

function RenderTeil({ frei }: { frei: boolean }) {
  const { projekt, format, speicher, melde, sage, status } = useProjekt();
  const [weg, setzeWeg] = useState<Weg>("studio");
  const [laeuft, setzeLaeuft] = useState<"" | "vorschau" | "render">("");
  const schluesselDa = status?.heygen.schluesselVorhanden ?? false;
  // Eine Vorschau gilt nur für genau diesen Inhalt. Jede Änderung blendet sie aus.
  const grundlage = JSON.stringify([format, weg, projekt.thema, projekt.fassungen[format], projekt.heygen]);
  const [vorschau, setzeVorschau] = useState<{ grundlage: string; wert: Vorschau } | null>(null);
  const v = frei && vorschau?.grundlage === grundlage ? vorschau.wert : null;

  const lade = async () => {
    setzeLaeuft("vorschau");
    try {
      setzeVorschau({ grundlage, wert: await speicher.nachSpeichern(() => dienst.vorschau(projekt.id, format, weg)) });
    } catch (e) {
      melde(e);
    } finally {
      setzeLaeuft("");
    }
  };
  const bestaetige = async () => {
    if (!v) return;
    setzeLaeuft("render");
    try {
      const r = await speicher.nachSpeichern(() => dienst.render(projekt.id, format, weg, v.bestaetigung));
      if (r.status === "laeuft") sage("Auftrag ist bei HeyGen.");
    } catch (e) {
      melde(e);
    } finally {
      setzeVorschau(null);
      await speicher.neuLaden().catch(melde);
      setzeLaeuft("");
    }
  };

  return (
    <section className="tafel" aria-labelledby="v-render">
      <h2 id="v-render">2. Video hier beauftragen</h2>
      {dienst.demo ? <p className="kasten">{NUR_LOKAL}</p> : status && !schluesselDa && <p className="kasten">Es ist kein HeyGen-Schlüssel hinterlegt. Trage HEYGEN_API_KEY in die Datei .env ein und starte die App neu.</p>}
      <fieldset className="wege">
        <legend>Weg</legend>
        <label>
          <input type="radio" name="weg" data-testid="weg-studio" checked={weg === "studio"} onChange={() => setzeWeg("studio")} />
          <span><strong>Studio</strong>Szene für Szene, der Sprechtext geht wörtlich an HeyGen. Einblendungen ergänzt du danach von Hand.</span>
        </label>
        <label>
          <input type="radio" name="weg" data-testid="weg-agent" checked={weg === "agent"} onChange={() => setzeWeg("agent")} />
          <span><strong>Video Agent</strong>HeyGen gestaltet frei nach dem Prompt.</span>
        </label>
      </fieldset>
      {weg === "agent" && <p className="kasten warn">Der Wortlaut ist auf diesem Weg nicht garantiert. Vergleiche das fertige Video Satz für Satz mit dem geprüften Text.</p>}
      <AvatarWahl schluesselDa={schluesselDa} />
      <p><button type="button" className="knopf" data-testid="vorschau-laden" disabled={!frei || !schluesselDa || laeuft !== ""} onClick={() => void lade()}>{laeuft === "vorschau" ? "Vorschau wird geladen …" : "Kosten und Inhalt ansehen"}</button></p>
      {v && (
        <div className="vorschau">
          <dl className="werte">
            <div><dt>Dauer, geschätzt</dt><dd className="mono">{zeitmarke(v.sekunden)}</dd></div>
            <div><dt>Kosten</dt><dd data-testid="kosten">{preis(v.kostenUsd)}</dd></div>
          </dl>
          {v.kostenUsd === null && <p className="hinweis">Trage HEYGEN_USD_PER_MINUTE in die Datei .env ein, dann rechnet die App den Preis aus.</p>}
          <details>
            <summary>Diesen Inhalt bekommt HeyGen</summary>
            <pre tabIndex={0}>{JSON.stringify(v.anfrage, null, 2)}</pre>
          </details>
          <p><button type="button" className="knopf haupt" data-testid="render-bestaetigen" disabled={laeuft !== ""} onClick={() => void bestaetige()}>{laeuft === "render" ? "Wird gesendet …" : `Kostenpflichtig beauftragen: ${preis(v.kostenUsd)}`}</button></p>
        </div>
      )}
    </section>
  );
}

function RenderZeile({ render: r, aktiv }: { render: Render; aktiv: boolean }) {
  const { projekt, speicher, melde } = useProjekt();
  const [laeuft, setzeLaeuft] = useState(false);
  const [fehler, setzeFehler] = useState("");
  const wartet = (r.status === "laeuft" || r.status === "gesendet") && Boolean(r.videoId ?? r.sessionId);

  // Alle 10 Sekunden eine Abfrage, bis ein Endstatus erreicht ist oder ein Fehler auftritt.
  useEffect(() => {
    if (!wartet || fehler || !aktiv) return;
    let zuende = false;
    let uhr: ReturnType<typeof setTimeout>;
    const frage = async () => {
      try {
        const neu = await dienst.aktualisieren(projekt.id, r.id);
        if (neu.status !== r.status || neu.videoId !== r.videoId) await speicher.neuLaden();
      } catch (e) {
        if (!zuende) setzeFehler(nachricht(e));
        return;
      }
      if (!zuende) uhr = setTimeout(() => void frage(), ABFRAGE_MS);
    };
    uhr = setTimeout(() => void frage(), ABFRAGE_MS);
    return () => { zuende = true; clearTimeout(uhr); };
  }, [wartet, fehler, aktiv, projekt.id, r.id, r.status, r.videoId, speicher]);

  const tue = async (was: () => Promise<Render>) => {
    setzeLaeuft(true);
    setzeFehler("");
    try {
      await was();
    } catch (e) {
      if (e instanceof AppFehler && e.code === "nicht_erlaubt") melde(e);
      else setzeFehler(nachricht(e));
    } finally {
      await speicher.neuLaden().catch(melde);
      setzeLaeuft(false);
    }
  };

  return (
    <li className="eintrag render" data-testid="render" data-status={r.status}>
      <div className="eintrag-kopf">
        <span className="renderstatus">{STATUS[r.status]}</span>
        <span>{r.format === "youtube" ? "YouTube" : "LinkedIn"} · {r.weg === "studio" ? "Studio" : "Video Agent"} · {datum(r.gestartetAm)}</span>
        <span className="ende">{r.dauerEcht === null ? `geschätzt ${zeitmarke(r.dauerGeschaetzt)}` : `${zeitmarke(r.dauerEcht)}, geschätzt ${zeitmarke(r.dauerGeschaetzt)}`} · {preis(r.kostenGeschaetztUsd)}</span>
      </div>
      {r.fehler && <p className="fehlt">{r.fehler}</p>}
      {fehler && <p className="fehlt" role="alert">{fehler} {wartet && <button type="button" className="textknopf" disabled={laeuft} onClick={() => void tue(() => dienst.aktualisieren(projekt.id, r.id))}>Erneut nachfragen</button>}</p>}
      {wartet && !fehler && <p className="hinweis">Fragt alle 10 Sekunden nach, solange dieser Bereich offen ist.</p>}
      {r.status === "unklar" && (
        <div>
          <p>Schau zuerst in deinem HeyGen-Konto nach, ob das Video entsteht. „Erneut senden“ schickt denselben Auftrag mit demselben Schlüssel. HeyGen erkennt ihn innerhalb von 24 Stunden wieder und legt kein zweites Video an.</p>
          <button type="button" className="knopf" data-testid="render-wiederholen" disabled={laeuft} onClick={() => void tue(() => dienst.wiederholen(projekt.id, r.id))}>Erneut senden</button>
        </div>
      )}
      {r.dateien.video && (
        <div className="fertig">
          <video controls preload="metadata" src={dienst.medienUrl(projekt.id, r.dateien.video)} aria-label="Fertiges Video" />
          <p className="knopfreihe">
            <a href={dienst.medienUrl(projekt.id, r.dateien.video)} download>Video laden</a>
            {r.dateien.untertitel && <a href={dienst.medienUrl(projekt.id, r.dateien.untertitel)} download>Untertitel laden</a>}
          </p>
        </div>
      )}
    </li>
  );
}

function PaketTeil({ frei }: { frei: boolean }) {
  const { projekt, format, speicher, melde } = useProjekt();
  const { wert, fehler } = useGeladen<Paket>(frei ? `${projekt.revision}-${format}` : null, () => speicher.nachSpeichern(() => dienst.paket(projekt.id, format)));
  const text = format === "youtube" ? wert?.beschreibung : wert?.linkedinText;
  return (
    <section className="tafel" aria-labelledby="v-paket">
      <h2 id="v-paket">Paket für die Veröffentlichung</h2>
      <p>Titel, Beschreibung, Quellen, Einblendungen und das neueste fertige Video dieser Fassung. Hochgeladen wird von Hand.</p>
      <p className="kasten">Auf YouTube beim Hochladen die Angabe zu veränderten oder synthetischen Inhalten auf „Ja“ stellen. Avatar und Stimme bilden dich nach.</p>
      {fehler && <p className="fehlt" role="alert">{fehler}</p>}
      <div className="feld">
        <label htmlFor="paket-text">{format === "youtube" ? "Beschreibung" : "Beitragstext"}</label>
        <textarea id="paket-text" readOnly rows={8} value={text ?? ""} placeholder={frei ? "" : "Erscheint nach der Freigabe."} />
      </div>
      <div className="knopfreihe">
        <button type="button" className="knopf haupt" data-testid="paket-laden" disabled={!frei} onClick={() => void speicher.nachSpeichern(() => dienst.paketLaden(projekt.id, format)).catch(melde)}>Paket als ZIP laden</button>
        <Kopieren text={text ?? ""} name="Text kopieren" />
      </div>
    </section>
  );
}

export function Video() {
  const { projekt, format, springe } = useProjekt();
  const offen = useMemo(() => pruefe(projekt, format).offen.length, [projekt, format]);
  const frei = offen === 0;
  const renders = projekt.renders.toReversed();
  return (
    <>
      <h1 className="nur-vorlesen">Video</h1>
      <Zeitleiste onWahl={(id) => springe("szenen", `szene-${id}`)} />
      {!frei && (
        <p className="freigabe zu">
          <strong>Gesperrt</strong>
          <span>In der Prüfung {offen === 1 ? "ist ein Punkt" : `sind ${offen} Punkte`} offen. Danach sind Prompt, Render und Paket verfügbar.</span>
          <button type="button" className="knopf haupt" onClick={() => springe("pruefung")}>Zur Prüfung</button>
        </p>
      )}
      <div className="spalten">
        <PromptTeil frei={frei} />
        <RenderTeil frei={frei} />
      </div>
      <section aria-labelledby="v-verlauf">
        <h2 id="v-verlauf">Verlauf</h2>
        {renders.length === 0 && <p className="leer">Noch kein Render.</p>}
        <ol className="eintraege">{renders.map((r) => <RenderZeile key={r.id} render={r} aktiv={!dienst.demo} />)}</ol>
      </section>
      <PaketTeil frei={frei} />
    </>
  );
}
