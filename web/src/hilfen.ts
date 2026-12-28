export const neueId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");

export const nachricht = (e: unknown): string => (e instanceof Error ? e.message : "Unerwarteter Fehler.");

export const datum = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
};

export const preis = (usd: number | null): string =>
  usd === null ? "Preis unbekannt" : `ca. ${usd.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} US-Dollar`;

export function gleich(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const namen = Object.keys(x);
  return namen.length === Object.keys(y).length && namen.every((n) => Object.hasOwn(y, n) && gleich(x[n], y[n]));
}

export const merken = {
  lies(speicher: "lokal" | "tab", name: string): string | null {
    try {
      return (speicher === "lokal" ? localStorage : sessionStorage).getItem(`avatorium-${name}`);
    } catch {
      return null;
    }
  },
  setze(speicher: "lokal" | "tab", name: string, wert: string): void {
    try {
      (speicher === "lokal" ? localStorage : sessionStorage).setItem(`avatorium-${name}`, wert);
    } catch {
      /* Ohne Speicherzugriff gilt die Wahl nur bis zum Neuladen. */
    }
  },
};
