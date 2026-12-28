import { useId, useState, type ReactNode } from "react";
import { istWebadresse } from "../../../shared/schema.ts";

type Basis = { label: ReactNode; hinweis?: ReactNode; testid?: string; id?: string; klasse?: string };

export function Feld({ label, hinweis, id, klasse, children }: Pick<Basis, "label" | "hinweis" | "klasse"> & { id: string; children: ReactNode }) {
  return (
    <div className={`feld ${klasse ?? ""}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hinweis && <p className="hinweis" id={`${id}-hinweis`}>{hinweis}</p>}
    </div>
  );
}

export function Textfeld({ label, hinweis, testid, id, klasse, wert, setze, zeilen = 0, maxLength, platzhalter }: Basis & { wert: string; setze: (w: string) => void; zeilen?: number; maxLength?: number; platzhalter?: string }) {
  const eigen = useId();
  const feldId = id ?? eigen;
  const gemeinsam = {
    id: feldId, value: wert, maxLength, placeholder: platzhalter, "data-testid": testid, autoComplete: "off",
    "aria-describedby": hinweis ? `${feldId}-hinweis` : undefined,
  };
  return (
    <Feld label={label} hinweis={hinweis} id={feldId} klasse={klasse}>
      {zeilen > 0 ? <textarea {...gemeinsam} rows={zeilen} onChange={(e) => setze(e.target.value)} /> : <input type="text" {...gemeinsam} onChange={(e) => setze(e.target.value)} />}
    </Feld>
  );
}

export function Auswahlfeld<T extends string>({ label, hinweis, testid, id, klasse, wert, setze, werte, gesperrt }: Basis & { wert: T; setze: (w: T) => void; werte: readonly (readonly [T, string])[]; gesperrt?: boolean }) {
  const eigen = useId();
  const feldId = id ?? eigen;
  return (
    <Feld label={label} hinweis={hinweis} id={feldId} klasse={klasse}>
      <select id={feldId} value={wert} disabled={gesperrt} data-testid={testid} onChange={(e) => setze(e.target.value as T)}>
        {werte.map(([w, name]) => <option key={w} value={w}>{name}</option>)}
      </select>
    </Feld>
  );
}

const liesZahl = (t: string) => (t.trim() === "" ? null : Number(t.replace(",", ".")));

/** Übernimmt nur gültige Zahlen. Ungültiges bleibt im Feld stehen und wird erklärt. */
export function Zahlenfeld({ label, hinweis, testid, klasse, wert, setze, min, max, einheit, leerErlaubt = false }: Basis & { wert: number | null; setze: (w: number | null) => void; min: number; max?: number; einheit?: string; leerErlaubt?: boolean }) {
  const id = useId();
  const [entwurf, setzeEntwurf] = useState<string | null>(null);
  const passt = (n: number | null) => (n === null ? leerErlaubt : Number.isFinite(n) && n >= min && (max === undefined || n <= max));
  const text = entwurf ?? (wert === null ? "" : String(wert).replace(".", ","));
  const falsch = entwurf !== null && !passt(liesZahl(entwurf));
  const regel = max === undefined ? `Eine Zahl ab ${min}.` : `Eine Zahl von ${min} bis ${max}.`;
  return (
    <Feld label={label} id={id} klasse={klasse} hinweis={falsch ? <span className="fehlt">{regel} Noch nicht übernommen.</span> : hinweis}>
      <span className="mit-einheit">
        <input
          id={id} type="text" inputMode="decimal" autoComplete="off" value={text} data-testid={testid} aria-invalid={falsch || undefined}
          aria-describedby={falsch || hinweis ? `${id}-hinweis` : undefined}
          onChange={(e) => {
            setzeEntwurf(e.target.value);
            const n = liesZahl(e.target.value);
            if (passt(n)) setze(n);
          }}
          onBlur={() => !falsch && setzeEntwurf(null)}
        />
        {einheit && <span aria-hidden="true">{einheit}</span>}
      </span>
    </Feld>
  );
}

/** Eine halb getippte Adresse geht erst ins Projekt, wenn das Feld verlassen wird. */
export function Adressfeld({ label, wert, setze, testid }: Basis & { wert: string; setze: (w: string) => void }) {
  const id = useId();
  const [entwurf, setzeEntwurf] = useState<string | null>(null);
  const text = entwurf ?? wert;
  const falsch = entwurf === null && wert !== "" && !istWebadresse(wert);
  return (
    <Feld label={label} id={id} klasse="breit" hinweis={falsch && <span className="fehlt">Die Adresse muss mit http:// oder https:// beginnen.</span>}>
      <input
        id={id} type="text" inputMode="url" autoComplete="off" spellCheck={false} value={text} data-testid={testid} aria-invalid={falsch || undefined}
        aria-describedby={falsch ? `${id}-hinweis` : undefined} placeholder="https://"
        onChange={(e) => {
          const neu = e.target.value.trim();
          setzeEntwurf(e.target.value);
          if (neu === "" || istWebadresse(neu)) setze(neu);
        }}
        onBlur={() => {
          if (entwurf === null) return;
          const neu = entwurf.trim();
          setze(/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(neu) ? `https://${neu}` : neu);
          setzeEntwurf(null);
        }}
      />
    </Feld>
  );
}

export function Haken({ label, wert, setze, testid, id, gesperrt, beschreibung }: { label: ReactNode; wert: boolean; setze: (w: boolean) => void; testid?: string; id?: string; gesperrt?: boolean; beschreibung?: string }) {
  return (
    <label className="haken">
      <input type="checkbox" id={id} checked={wert} disabled={gesperrt} data-testid={testid} aria-describedby={beschreibung} onChange={(e) => setze(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
