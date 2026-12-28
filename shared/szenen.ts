import type { Szene } from "./typen.ts";

export const leereSzene = (id: string, art: Szene["art"] = "avatar"): Szene => ({
  id, art, sprechtext: "", regie: "", bildidee: "", einblendung: "", standdauer: 5, bild: null,
});

const ABKUERZUNG = /(?:^|[\s(„"])(?:z|B|d|h|u|a|o|s|i|v|m|e|g|bzw|ca|Dr|Prof|vgl|Nr|Abb|Tab|etc|inkl|ggf|evtl|sog|usw|bspw|Fig|vs|approx)\.$/;

/** „am 3. Tag“, aber nicht „erkennt die KI 95.“ */
const istOrdnungszahl = (davor: string) => {
  const zahl = /(?:^|\s)(\d{1,2})\.$/.exec(davor)?.[1];
  return zahl !== undefined && Number(zahl) <= 31;
};

/** Stellen direkt hinter einem Satzende, jeweils vor dem Leerraum. */
function satzgrenzen(t: string): number[] {
  const stellen: number[] = [];
  for (const treffer of t.matchAll(/[.!?…]+["“”»«')\]]*(?=\s+\S)/g)) {
    const ende = treffer.index + treffer[0].length;
    const davor = t.slice(0, ende);
    const danach = t.slice(ende).trimStart();
    // „z. B.“, „ca. 5“ und „am 3. Tag“ beenden keinen Satz.
    if (treffer[0] === "." && (ABKUERZUNG.test(davor) || istOrdnungszahl(davor) || /^[a-zäöüß]/.test(danach))) continue;
    stellen.push(ende);
  }
  return stellen;
}

/** Teilt an der Satzgrenze, die der Mitte am nächsten liegt, sonst am nächsten Leerraum. `null`, wenn es nichts zu teilen gibt. */
export function teileText(roh: string): [string, string] | null {
  const t = roh.trim();
  let stellen = satzgrenzen(t);
  if (stellen.length === 0) stellen = [...t.matchAll(/\s+/g)].map((m) => m.index);
  if (stellen.length === 0) return null;
  const mitte = t.length / 2;
  const stelle = stellen.reduce((beste, s) => (Math.abs(s - mitte) < Math.abs(beste - mitte) ? s : beste));
  return [t.slice(0, stelle).trimEnd(), t.slice(stelle).trimStart()];
}

/** Die erste Hälfte behält ID und Einblendung, damit im Bild nichts doppelt erscheint. */
export function teileSzene(szene: Szene, neueId: string): [Szene, Szene] | null {
  const teile = teileText(szene.sprechtext);
  if (!teile) return null;
  return [
    { ...szene, sprechtext: teile[0] },
    { ...szene, id: neueId, sprechtext: teile[1], einblendung: "", bild: szene.bild && { ...szene.bild } },
  ];
}

export function verschiebe<T>(liste: T[], von: number, nach: number): T[] {
  if (von < 0 || nach < 0 || von >= liste.length || nach >= liste.length) return liste;
  const neu = [...liste];
  neu.splice(nach, 0, ...neu.splice(von, 1));
  return neu;
}
