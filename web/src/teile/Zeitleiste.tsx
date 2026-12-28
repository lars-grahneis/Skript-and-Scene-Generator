import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { SPRECHTEMPO, ZIELBEREICH, gesamtDauer, startzeiten, szenenDauer, zeitmarke } from "../../../shared/dauer.ts";
import { FORMATE, type Format, type Szene } from "../../../shared/typen.ts";
import { useProjekt } from "../kontext.ts";

const FORMATNAME: Record<Format, [string, string]> = { youtube: ["YouTube", "16:9"], linkedin: ["LinkedIn", "9:16"] };
const MIN_PIXEL_JE_SEKUNDE = 3.6;

/** Ein Balken je Wort, Höhe nach Wortlänge. So sieht man, wo dicht gesprochen wird. */
function Wortspur({ text }: { text: string }) {
  const w = text.split(/\s+/).filter(Boolean);
  if (w.length === 0) return null;
  const d = w.map((wort, i) => {
    const h = Math.min(18, 3 + wort.length * 1.2);
    return `M${i * 3 + 1} ${10 - h / 2}v${h}`;
  });
  return (
    <svg className="wortspur" viewBox={`0 0 ${w.length * 3} 20`} preserveAspectRatio="none" aria-hidden="true">
      <path d={d.join("")} />
    </svg>
  );
}

const teilung = (pixel: number) => [5, 10, 15, 30, 60, 120].find((s) => s * pixel >= 52) ?? 300;

export function Zeitleiste({ aktiv, offen, onWahl }: { aktiv?: string | null; offen?: ReadonlySet<string>; onWahl: (id: string) => void }) {
  const { projekt, format, setzeFormat } = useProjekt();
  const { sprache } = projekt.thema;
  const { szenen } = projekt.fassungen[format];
  const rahmen = useRef<HTMLDivElement>(null);
  const [breite, setzeBreite] = useState(800);

  useEffect(() => {
    const el = rahmen.current;
    if (!el) return;
    const beobachter = new ResizeObserver(([e]) => e && setzeBreite(e.contentRect.width));
    beobachter.observe(el);
    return () => beobachter.disconnect();
  }, []);

  useEffect(() => {
    // Nur die Leiste scrollen. scrollIntoView würde die ganze Seite bewegen, auch mitten in einem Klick.
    const leiste = rahmen.current;
    const clip = aktiv ? leiste?.querySelector<HTMLElement>(`[data-clip="${CSS.escape(aktiv)}"]`) : null;
    if (!leiste || !clip) return;
    const rechts = clip.offsetLeft + clip.offsetWidth;
    if (clip.offsetLeft < leiste.scrollLeft) leiste.scrollLeft = clip.offsetLeft;
    else if (rechts > leiste.scrollLeft + leiste.clientWidth) leiste.scrollLeft = rechts - leiste.clientWidth;
  }, [aktiv, format]);

  const ziel = ZIELBEREICH[format];
  const gesamt = gesamtDauer(szenen, sprache);
  const starts = startzeiten(szenen, sprache);
  const ende = Math.max(gesamt, ziel.min) * 1.04;
  const pixel = Math.max((breite - 2) / ende, MIN_PIXEL_JE_SEKUNDE);
  const schritt = teilung(pixel);
  const ausserhalb = szenen.length > 0 && (gesamt < ziel.min || gesamt > ziel.max);
  const aktiverStart = starts[szenen.findIndex((s) => s.id === aktiv)];
  const lage = (start: number, dauer: number): CSSProperties => ({ left: start * pixel, width: dauer * pixel });

  const pfeile = (e: KeyboardEvent<HTMLDivElement>) => {
    const sprung = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!sprung) return;
    const clips = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const naechster = clips[clips.indexOf(document.activeElement as HTMLButtonElement) + sprung];
    if (naechster) {
      e.preventDefault();
      naechster.focus();
    }
  };
  const zusatz = (s: Szene, i: number) => `ab ${zeitmarke(starts[i] ?? 0)}, ${szenenDauer(s, sprache)} Sekunden${offen?.has(s.id) ? ", offener Punkt" : ""}`;

  return (
    <section className="schnitt" aria-label="Zeitleiste">
      <div className="schnitt-kopf">
        <div className="umschalter" role="group" aria-label="Fassung">
          {FORMATE.map((f) => (
            <button key={f} type="button" data-testid={`format-${f}`} aria-pressed={f === format} onClick={() => setzeFormat(f)}>
              {FORMATNAME[f][0]} <span className="mono">{FORMATNAME[f][1]}</span>
            </button>
          ))}
        </div>
        <p className="zeitanzeige">
          <span className="mono gross" data-testid="gesamtdauer">{zeitmarke(gesamt)}</span>
          <span>{szenen.length === 1 ? "1 Szene" : `${szenen.length} Szenen`} · Ziel {ziel.text}</span>
        </p>
      </div>

      <div className="schiene-rahmen">
        <div className="spurnamen" aria-hidden="true"><span>Bild</span><span>Ton</span><span>Text</span></div>
        <div className="schiene" ref={rahmen} data-testid="zeitleiste" role="group" aria-label={`Szenen der Fassung ${FORMATNAME[format][0]}`} onKeyDown={pfeile}>
          <div className="spuren" style={{ width: ende * pixel }}>
            <div className="lineal" aria-hidden="true">
              <span className="zielbereich" style={lage(ziel.min, Math.min(ziel.max, ende) - ziel.min)} />
              {Array.from({ length: Math.floor(ende / schritt) + 1 }, (_, i) => (
                <span key={i} className="strich mono" style={{ left: i * schritt * pixel }}>{zeitmarke(i * schritt)}</span>
              ))}
            </div>
            {szenen.map((s, i) => (
              <button
                key={s.id} type="button" className={`clip ${s.art}`} data-clip={s.id} data-offen={offen?.has(s.id) || undefined}
                aria-current={s.id === aktiv || undefined} title={`Szene ${i + 1}, ${zusatz(s, i)}`}
                style={lage(starts[i] ?? 0, szenenDauer(s, sprache))} onClick={() => onWahl(s.id)}
              >
                <span className="clip-bild"><b className="mono"><span className="nur-vorlesen">Szene </span>{i + 1}</b> <span>{s.art === "bild" ? "Bild" : "Avatar"}</span></span>
                <span className="clip-ton"><Wortspur text={s.sprechtext} /></span>
                <span className="clip-text">{s.einblendung}</span>
                <span className="nur-vorlesen">, {zusatz(s, i)}</span>
              </button>
            ))}
            {aktiverStart !== undefined && <span className="abspielkopf" style={{ left: aktiverStart * pixel }} aria-hidden="true" />}
          </div>
        </div>
      </div>

      {szenen.length === 0 && <p className="leer">Noch keine Szene in dieser Fassung.</p>}
      <p className="hinweis" role="status">
        {ausserhalb && (
          <strong>
            {gesamt < ziel.min ? `${zeitmarke(ziel.min - gesamt)} unter` : `${zeitmarke(gesamt - ziel.max)} über`} dem Zielbereich. Das sperrt nichts.{" "}
          </strong>
        )}
        Dauer geschätzt mit {SPRECHTEMPO[sprache]} Wörtern je Minute. Das ist ein Startwert ohne Beleg.
      </p>
    </section>
  );
}
