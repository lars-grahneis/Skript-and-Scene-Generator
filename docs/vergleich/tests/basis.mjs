const ort = process.env.STARTSTAND ?? "/home/user/Skript-and-Scene-Generator";
export const H = await import(`${ort}/tests/acceptance/helfer.mjs`);
export const wort = (n) => Array.from({ length: n }, (_, i) => `wort${i}`).join(" ");
export const szene = (x = {}) => ({ id: `s${Math.random().toString(36).slice(2, 10)}`, art: "avatar", sprechtext: "Ein kurzer Satz.", regie: "", bildidee: "", einblendung: "", standdauer: 5, bild: null, ...x });
export const bild = (x = {}) => ({ datei: "x.png", herkunft: "schema", kiErzeugt: false, quelle: "", anonymisiert: false, rechteGeklaert: true, ...x });
