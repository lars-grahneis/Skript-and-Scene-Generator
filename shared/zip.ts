/** Kleiner ZIP-Schreiber ohne Kompression. Texte sind klein, Videos sind bereits komprimiert. */
const TABELLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(daten: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of daten) c = (TABELLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const kopf = (felder: [groesse: 2 | 4, wert: number][]) => {
  const daten = new Uint8Array(felder.reduce((n, [g]) => n + g, 0));
  const sicht = new DataView(daten.buffer);
  let stelle = 0;
  for (const [g, wert] of felder) {
    if (g === 2) sicht.setUint16(stelle, wert, true);
    else sicht.setUint32(stelle, wert, true);
    stelle += g;
  }
  return daten;
};

export function zip(dateien: { name: string; inhalt: Uint8Array | string }[], zeit = new Date()): Uint8Array<ArrayBuffer>[] {
  const text = new TextEncoder();
  const dosZeit = (zeit.getHours() << 11) | (zeit.getMinutes() << 5) | (zeit.getSeconds() >> 1);
  const dosDatum = ((Math.max(1980, zeit.getFullYear()) - 1980) << 9) | ((zeit.getMonth() + 1) << 5) | zeit.getDate();
  const teile: Uint8Array[] = [];
  const verzeichnis: Uint8Array[] = [];
  let stelle = 0;
  const schreibe = (ziel: Uint8Array[], ...stuecke: Uint8Array[]) => ziel.push(...stuecke);

  for (const d of dateien) {
    const name = text.encode(d.name);
    const inhalt = typeof d.inhalt === "string" ? text.encode(d.inhalt) : d.inhalt;
    // Version, Flag für UTF-8-Namen, Verfahren „gespeichert“, Zeit, Prüfsumme, Größen, Namenslänge, Zusatzfeld
    const gemeinsam: [2 | 4, number][] = [
      [2, 20], [2, 0x0800], [2, 0], [2, dosZeit], [2, dosDatum], [4, crc32(inhalt)], [4, inhalt.length], [4, inhalt.length], [2, name.length], [2, 0],
    ];
    const lokal = kopf([[4, 0x04034b50], ...gemeinsam]);
    schreibe(teile, lokal, name, inhalt);
    schreibe(verzeichnis, kopf([[4, 0x02014b50], [2, 20], ...gemeinsam, [2, 0], [2, 0], [2, 0], [4, 0], [4, stelle]]), name);
    stelle += lokal.length + name.length + inhalt.length;
  }
  const groesse = verzeichnis.reduce((n, t) => n + t.length, 0);
  const ende = kopf([[4, 0x06054b50], [2, 0], [2, 0], [2, dateien.length], [2, dateien.length], [4, groesse], [4, stelle], [2, 0]]);
  return [...teile, ...verzeichnis, ende] as Uint8Array<ArrayBuffer>[];
}
