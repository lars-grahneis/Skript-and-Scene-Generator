import { Plus, Trash2, ArrowRight, ExternalLink } from "lucide-react";
import { AI, Field, Choice, Check, Formats, test, jump } from "./controls";
import { source, section, review, type Project } from "./model";
import { uid, type Editor } from "./editor";
export type Props = { ed: Editor };
export function Topic({ ed }: { ed: Editor }) {
  const { p, edit } = ed,
    t = p.thema;
  function field(
    key: "titel" | "zielgruppe" | "lernziel" | "notizen",
    label: string,
    area = false,
  ) {
    return (
      <Field
        label={label}
        area={area}
        id={"feld-" + key}
        value={t[key]}
        set={(v) => edit(() => (t[key] = v))}
      />
    );
  }
  return (
    <div className="columns">
      <article className="stack">
        {field("titel", "Videotitel")}
        {field("zielgruppe", "Zielgruppe")}
        {field("lernziel", "Ein Lernziel", true)}
        <div className="grid">
          <label>
            Videosprache
            <select
              {...test("feld-sprache")}
              value={t.sprache}
              onChange={(e) =>
                edit(() => (t.sprache = e.target.value === "de" ? "de" : "en"))
              }
            >
              <option value="de">Deutsch</option>
              <option value="en">Englisch</option>
            </select>
          </label>
          <label>
            Zieldauer in Minuten
            <input
              type="number"
              min="4"
              max="8"
              {...test("feld-zielminuten")}
              value={t.zielminuten || ""}
              onChange={(e) =>
                edit(() => (t.zielminuten = Number(e.target.value)))
              }
            />
          </label>
        </div>
      </article>
      <article className="stack">
        {field("notizen", "Notizen für das Skript", true)}
        <p>
          Keine Patientendaten eingeben. KI-Aufträge enthalten Thema, Notizen
          und Quellen.
        </p>
        <a className="button primary" href={"#/projekt/" + p.id + "/quellen"}>
          Weiter zu Quellen <ArrowRight />
        </a>
      </article>
    </div>
  );
}
function Link({ q }: { q: Project["quellen"][number] }) {
  return /^https?:\/\//i.test(q.url) && URL.canParse(q.url) ? (
    <a
      {...test("quelle-link")}
      href={q.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {q.titel || q.url} <ExternalLink />
    </a>
  ) : (
    <span>{q.titel || "Quelle ohne Link"}</span>
  );
}
export function Sources({ ed }: Props) {
  const { p, edit } = ed;
  return (
    <>
      <AI ed={ed} task="quellen" />
      <button
        {...test("quelle-hinzufuegen")}
        onClick={() =>
          edit(() =>
            p.quellen.push({
              id: uid(),
              titel: "",
              art: "artikel",
              registernummer: "",
              stand: "",
              url: "",
              geprueft: false,
            }),
          )
        }
      >
        <Plus />
        Quelle hinzufügen
      </button>
      {p.quellen.map((q) => (
        <article key={q.id} {...test("quelle")} className="stack">
          <div className="row">
            <Link q={q} />
            <button
              onClick={() =>
                edit(() => {
                  p.quellen = p.quellen.filter((x) => x !== q);
                  for (const a of p.aussagen)
                    a.quellenIds = a.quellenIds.filter((id) => id !== q.id);
                })
              }
            >
              <Trash2 />
              Entfernen
            </button>
          </div>
          <Field
            label="Titel"
            value={q.titel}
            set={(v) => edit(() => (q.titel = v))}
          />
          <div className="grid">
            <Choice
              label="Art"
              value={q.art}
              items={source.shape.art.options}
              set={(v) => edit(() => (q.art = v))}
            />
            <Field
              label="Registernummer oder DOI"
              value={q.registernummer}
              set={(v) => edit(() => (q.registernummer = v))}
            />
            <Field
              label="Stand"
              value={q.stand}
              set={(v) => edit(() => (q.stand = v))}
            />
          </div>
          <Field
            label="Link (http oder https)"
            value={q.url}
            set={(v) => edit(() => (q.url = v))}
          />
          <Check
            label="Quelle geöffnet und geprüft"
            value={q.geprueft}
            set={(v) => edit(() => (q.geprueft = v))}
          />
        </article>
      ))}
    </>
  );
}
export function Script({ ed }: Props) {
  const { p, edit } = ed;
  const parts = p.skript.abschnitte;
  return (
    <>
      <AI ed={ed} task="skript" />
      <div className="columns">
        <section className="stack">
          <h2>Abschnitte</h2>
          {parts.map((s, i) => (
            <article {...test("abschnitt")} data-typ={s.typ} key={s.id}>
              <div className="row">
                <Choice
                  label={"Abschnitt " + (i + 1)}
                  value={s.typ}
                  items={section.shape.typ.options}
                  set={(v) => edit(() => (s.typ = v))}
                />
                <button
                  aria-label="Abschnitt entfernen"
                  onClick={() => edit(() => parts.splice(i, 1))}
                >
                  <Trash2 />
                </button>
              </div>
              <Field
                label="Text"
                area
                value={s.text}
                set={(v) => edit(() => (s.text = v))}
              />
            </article>
          ))}
          <button
            onClick={() =>
              edit(() =>
                parts.push({
                  id: uid(),
                  typ: parts.length ? "kernkonzept" : "lernziel",
                  text: "",
                }),
              )
            }
          >
            <Plus />
            Abschnitt
          </button>
        </section>
        <section className="stack">
          <h2>Fachaussagen</h2>
          {p.aussagen.map((a, i) => (
            <article
              key={a.id}
              id={"claim-" + a.id}
              tabIndex={-1}
              {...test("aussage")}
              className="stack"
            >
              <Field
                label={"Aussage " + (i + 1)}
                area
                value={a.text}
                set={(v) => edit(() => (a.text = v))}
              />
              {!p.quellen.some((q) => a.quellenIds.includes(q.id)) && (
                <strong {...test("ohne-beleg")}>Ohne Beleg</strong>
              )}
              {p.quellen.map((q) => (
                <Check
                  key={q.id}
                  label={q.titel || "Unbenannt"}
                  value={a.quellenIds.includes(q.id)}
                  set={(v) =>
                    edit(
                      () =>
                        (a.quellenIds = v
                          ? [...a.quellenIds, q.id]
                          : a.quellenIds.filter((x) => x !== q.id)),
                    )
                  }
                />
              ))}
              <button onClick={() => edit(() => p.aussagen.splice(i, 1))}>
                <Trash2 />
                Aussage entfernen
              </button>
            </article>
          ))}
          <button
            onClick={() =>
              edit(() =>
                p.aussagen.push({
                  id: uid(),
                  text: "",
                  quellenIds: [],
                  geprueft: false,
                }),
              )
            }
          >
            <Plus />
            Aussage
          </button>
        </section>
      </div>
    </>
  );
}
export function Review({ ed }: Props) {
  const { p, edit, format } = ed;
  const { offen, freigegeben } = review(p, format);
  function go(code: string, id: string | null) {
    if (code === "aussage_ungeprueft") return jump("verify-" + id);
    if (code === "patientenbezug_offen" || code === "wortlaut_offen")
      return jump("final");
    const claim = code === "aussage_ohne_beleg";
    location.hash = "/projekt/" + p.id + "/" + (claim ? "skript" : "szenen");
    setTimeout(() => jump((claim ? "claim-" : "scene-") + id), 100);
  }
  return (
    <>
      <Formats ed={ed} />
      <div className="columns">
        <section className="stack">
          {p.aussagen.map((a, i) => (
            <article
              id={"verify-" + a.id}
              tabIndex={-1}
              className="stack"
              key={a.id}
            >
              <Check
                id="aussage-pruefen"
                label={i + 1 + ". " + a.text}
                value={a.geprueft}
                set={(v) => edit(() => (a.geprueft = v))}
              />
              {p.quellen
                .filter((q) => a.quellenIds.includes(q.id))
                .map((q) => (
                  <Link key={q.id} q={q} />
                ))}
            </article>
          ))}
          <article className="stack" id="final" tabIndex={-1}>
            <Check
              id="kein-patientenbezug"
              label="Kein Patientenbezug in Text und Medien"
              value={p.pruefung.keinPatientenbezug}
              set={(v) => edit(() => (p.pruefung.keinPatientenbezug = v))}
            />
            <Check
              id="wortlaut-gelesen"
              label="Wortlaut und Einblendungen beider Fassungen gelesen"
              value={p.pruefung.wortlautGelesen}
              set={(v) => edit(() => (p.pruefung.wortlautGelesen = v))}
            />
          </article>
        </section>
        <article className="stack">
          <h2 {...test("freigabe-status")} data-freigegeben={freigegeben}>
            {freigegeben ? "Freigegeben" : offen.length + " offene Punkte"}
          </h2>
          {offen.map((o) => (
            <button
              key={o.code + o.bezug}
              {...test("offener-punkt")}
              data-code={o.code}
              onClick={() => go(o.code, o.bezug)}
            >
              {o.text}
              <ArrowRight />
            </button>
          ))}
          {freigegeben && (
            <a href={"#/projekt/" + p.id + "/video"}>Weiter zum Video →</a>
          )}
        </article>
      </div>
    </>
  );
}
