import { ladeKonfiguration } from "./konfiguration.ts";
import { programmStatus } from "./programm.ts";
import { Speicher } from "./speicher.ts";

const zeile = (zeichen: "✓" | "–" | "✗", name: string, text: string) => console.log(`${zeichen} ${name.padEnd(17)} ${text}`);

console.log("Avatorium: Diagnose\n");
let fehler = false;

const haupt = Number(process.versions.node.split(".")[0]);
if (haupt >= 22) zeile("✓", "Node", process.versions.node);
else {
  fehler = true;
  zeile("✗", "Node", `${process.versions.node} ist zu alt. Nötig ist Version 22 oder neuer.`);
}

try {
  const k = ladeKonfiguration();
  const { claude, codex } = await programmStatus(k);
  const programm = (name: string, s: typeof claude, hinweis: string) =>
    s.verfuegbar ? zeile("✓", name, `${s.version ?? "vorhanden"} (Anmeldung wird hier nicht geprüft)`) : zeile("–", name, `nicht gefunden. ${hinweis}`);
  programm("claude", claude, "Nur nötig für KI-Aufgaben mit Claude, sonst hilft die Zwischenablage.");
  programm("codex", codex, "Nur nötig für KI-Aufgaben mit ChatGPT, sonst hilft die Zwischenablage.");
  if (k.heygenSchluessel) zeile("✓", "HeyGen-Schlüssel", "vorhanden (Gültigkeit wird nicht geprüft)");
  else zeile("–", "HeyGen-Schlüssel", "nicht gesetzt. Der Prompt zum Kopieren funktioniert trotzdem.");
  zeile(k.usdProMinute === null ? "–" : "✓", "Preis je Minute", k.usdProMinute === null ? "nicht gesetzt. Die App zeigt „Preis unbekannt“." : `${k.usdProMinute} US-Dollar`);
  if (await new Speicher(k.datenordner).beschreibbar()) zeile("✓", "Datenordner", k.datenordner);
  else {
    fehler = true;
    zeile("✗", "Datenordner", `${k.datenordner} ist nicht beschreibbar.`);
  }
} catch (e) {
  fehler = true;
  zeile("✗", "Einstellungen", e instanceof Error ? e.message : String(e));
}

console.log(fehler ? "\nBitte die mit ✗ markierten Punkte beheben." : "\nDie App kann starten: npm run build && npm start");
process.exitCode = fehler ? 1 : 0;
