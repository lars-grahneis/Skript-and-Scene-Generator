import { useEffect, useState } from "react";

export function Kopieren({ text, name = "Kopieren", testid }: { text: string; name?: string; testid?: string }) {
  const [stand, setze] = useState<"" | "ok" | "nein">("");
  useEffect(() => {
    if (!stand) return;
    const uhr = setTimeout(() => setze(""), 4000);
    return () => clearTimeout(uhr);
  }, [stand]);
  return (
    <span className="kopieren">
      <button type="button" className="knopf" data-testid={testid} disabled={!text} onClick={() => navigator.clipboard.writeText(text).then(() => setze("ok"), () => setze("nein"))}>
        {name}
      </button>
      <span role="status">{stand === "ok" ? "Kopiert" : stand === "nein" ? "Kopieren nicht erlaubt. Markiere den Text und kopiere ihn von Hand." : ""}</span>
    </span>
  );
}
