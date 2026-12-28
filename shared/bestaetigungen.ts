import type { Bild, Projekt, Quelle, Szene } from "./typen.ts";

const gleicheMenge = (a: string[], b: string[]) => {
  const x = new Set(a);
  const y = new Set(b);
  return x.size === y.size && [...x].every((e) => y.has(e));
};

const wortlaut = (szenen: Szene[]) => JSON.stringify(szenen.map((s) => [s.id, s.sprechtext, s.einblendung]));
const kennzeichen = (q: Quelle) => JSON.stringify([q.titel, q.registernummer, q.stand, q.url]);

/** R-42: Setzt Bestätigungen zurück, deren Grundlage sich gegenüber `alt` geändert hat. Verändert `neu` nicht. */
export function bestaetigungenVerfallen(alt: Projekt, neu: Projekt): Projekt {
  const alteAussagen = new Map(alt.aussagen.map((a) => [a.id, a]));
  const alteQuellen = new Map(alt.quellen.map((q) => [q.id, q]));
  const wortlautGleich =
    wortlaut(alt.fassungen.youtube.szenen) === wortlaut(neu.fassungen.youtube.szenen) &&
    wortlaut(alt.fassungen.linkedin.szenen) === wortlaut(neu.fassungen.linkedin.szenen);

  return {
    ...neu,
    aussagen: neu.aussagen.map((a) => {
      const vorher = alteAussagen.get(a.id);
      const gueltig = vorher && vorher.text === a.text && gleicheMenge(vorher.quellenIds, a.quellenIds);
      return a.geprueft && !gueltig ? { ...a, geprueft: false } : a;
    }),
    quellen: neu.quellen.map((q) => {
      const vorher = alteQuellen.get(q.id);
      return q.geprueft && vorher && kennzeichen(vorher) !== kennzeichen(q) ? { ...q, geprueft: false } : q;
    }),
    pruefung: { ...neu.pruefung, wortlautGelesen: neu.pruefung.wortlautGelesen && wortlautGleich },
  };
}

const istKiHistologie = (b: Bild | null): b is Bild => b !== null && b.herkunft === "histologie" && b.kiErzeugt;

/** R-43: Ein als KI-Histologie gespeichertes Bild behält diese Kennzeichnung, bis es entfernt oder ersetzt wird. */
export function kiHistologieBleibt(alt: Projekt, neu: Projekt): Projekt {
  const gesperrt = new Set(
    [...alt.fassungen.youtube.szenen, ...alt.fassungen.linkedin.szenen].map((s) => s.bild).filter(istKiHistologie).map((b) => b.datei),
  );
  if (gesperrt.size === 0) return neu;
  const fest = (s: Szene): Szene =>
    s.bild && gesperrt.has(s.bild.datei) && !(s.bild.herkunft === "histologie" && s.bild.kiErzeugt) ? { ...s, bild: { ...s.bild, herkunft: "histologie", kiErzeugt: true } } : s;
  return {
    ...neu,
    fassungen: { youtube: { szenen: neu.fassungen.youtube.szenen.map(fest) }, linkedin: { szenen: neu.fassungen.linkedin.szenen.map(fest) } },
  };
}

/** Nächster gespeicherter Stand: Bestätigungen verfallen, feste Felder bleiben, die Revision steigt. */
export const naechsterStand = (alt: Projekt, neu: Projekt, jetzt = new Date().toISOString()): Projekt => ({
  ...kiHistologieBleibt(alt, bestaetigungenVerfallen(alt, neu)),
  id: alt.id,
  erstelltAm: alt.erstelltAm,
  revision: alt.revision + 1,
  aktualisiertAm: jetzt,
});
