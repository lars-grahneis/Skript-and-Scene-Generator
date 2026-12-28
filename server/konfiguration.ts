import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

export type Konfiguration = {
  port: number;
  datenordner: string;
  claude: string;
  codex: string;
  kiTimeoutMs: number;
  heygenSchluessel: string;
  heygenBasis: string;
  usdProMinute: number | null;
};

export const HEYGEN_STANDARD = "https://api.heygen.com";

function ausDatei(): NodeJS.Dict<string> {
  let inhalt: string;
  try {
    inhalt = readFileSync(resolve(".env"), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") console.warn("Die Datei .env ließ sich nicht lesen und wird übergangen.");
    return {};
  }
  return parseEnv(inhalt);
}

const ganzzahl = (name: string, wert: string | undefined, standard: number, max: number) => {
  if (!wert?.trim()) return standard;
  const n = Number(wert);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(`${name} muss eine ganze Zahl zwischen 1 und ${max} sein.`);
  return n;
};

/** R-03: Die Umgebung hat Vorrang vor .env, auch wenn eine Variable dort leer gesetzt ist. */
export function ladeKonfiguration(umgebung: NodeJS.Dict<string> = process.env, datei = ausDatei()): Konfiguration {
  const wert = (name: string) => (umgebung[name] ?? datei[name])?.trim();
  const preis = wert("HEYGEN_USD_PER_MINUTE")?.replace(",", ".");
  const usd = preis ? Number(preis) : null;
  if (usd !== null && !(Number.isFinite(usd) && usd >= 0)) throw new Error("HEYGEN_USD_PER_MINUTE muss eine Zahl sein, zum Beispiel 1.5.");
  const basis = wert("HEYGEN_BASE_URL") || HEYGEN_STANDARD;
  if (!/^https?:\/\//.test(basis) || !URL.canParse(basis)) throw new Error("HEYGEN_BASE_URL muss eine Adresse mit http:// oder https:// sein.");
  return {
    port: ganzzahl("AVATORIUM_PORT", wert("AVATORIUM_PORT"), 4317, 65_535),
    datenordner: resolve(wert("AVATORIUM_DATA_DIR") || "./data"),
    claude: wert("AVATORIUM_CLAUDE_BIN") || "claude",
    codex: wert("AVATORIUM_CODEX_BIN") || "codex",
    kiTimeoutMs: ganzzahl("AVATORIUM_KI_TIMEOUT_MS", wert("AVATORIUM_KI_TIMEOUT_MS"), 600_000, 2_147_483_647),
    heygenSchluessel: wert("HEYGEN_API_KEY") ?? "",
    heygenBasis: basis.replace(/\/+$/, ""),
    usdProMinute: usd,
  };
}

/** Entfernt den Schlüssel aus allem, was nach außen oder ins Protokoll geht. */
export const ohneSchluessel = (t: string, { heygenSchluessel }: Pick<Konfiguration, "heygenSchluessel">) =>
  heygenSchluessel ? t.replaceAll(heygenSchluessel, "•••") : t;
