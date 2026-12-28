import { describe, expect, it } from "vitest";
import { bestaetigungenVerfallen, kiHistologieBleibt } from "../../shared/bestaetigungen.ts";
import { gesamtDauer, szenenDauer, zeitmarke } from "../../shared/dauer.ts";
import { heygenPrompt } from "../../shared/heygen-prompt.ts";
import { kiPrompt } from "../../shared/ki-prompt.ts";
import { KI_SCHEMA, leseEingefuegt } from "../../shared/ki-schema.ts";
import { uebernehmeKi } from "../../shared/ki-uebernahme.ts";
import { bauePaket } from "../../shared/paket.ts";
import { pruefe } from "../../shared/pruefung.ts";
import { pruefeProjekt } from "../../shared/schema.ts";
import { teileSzene, teileText, verschiebe } from "../../shared/szenen.ts";
import type { Bild } from "../../shared/typen.ts";
import { ladeKonfiguration } from "../../server/konfiguration.ts";
import { demoProjekt } from "./hilfe.ts";

const bild = (teil: Partial<Bild> = {}): Bild => ({ datei: "x.png", herkunft: "schema", kiErzeugt: false, quelle: "", anonymisiert: false, rechteGeklaert: true, ...teil });
const woerter = (n: number) => Array(n).fill("wort").join(" ");

describe("R-06 Dauer", () => {
  const s = (art: "avatar" | "bild", sprechtext: string, standdauer = 7) => ({ art, sprechtext, standdauer });
  it("rechnet nach Sprechtempo, rundet und hält mindestens zwei Sekunden", () => {
    expect(szenenDauer(s("avatar", woerter(130)), "de")).toBe(60);
    expect(szenenDauer(s("avatar", woerter(150)), "en")).toBe(60);
    expect(szenenDauer(s("avatar", "eins"), "de")).toBe(2);
    expect(szenenDauer(s("avatar", woerter(75)), "en")).toBe(30);
  });
  it("nimmt die Standdauer nur bei Bildszenen ohne Sprechtext", () => {
    expect(szenenDauer(s("bild", " \n "), "de")).toBe(7);
    expect(szenenDauer(s("bild", woerter(13)), "de")).toBe(6);
    expect(szenenDauer(s("avatar", ""), "de")).toBe(0);
  });
  it("schreibt Zeitmarken", () => expect([0, 75, 3600].map(zeitmarke)).toEqual(["00:00", "01:15", "1:00:00"]));
});

describe("R-82 Teilen", () => {
  it("nimmt die Satzgrenze nahe der Mitte und verliert kein Wort", () => {
    for (const z of demoProjekt().fassungen.youtube.szenen) {
      const teile = teileText(z.sprechtext);
      expect(teile?.join(" ")).toBe(z.sprechtext);
      expect(teile?.[0]).toMatch(/[.!?]$/);
    }
  });
  it("trennt nicht nach Abkürzung oder Ordnungszahl, wohl aber nach einer Zahl am Satzende", () => {
    expect(teileText("Nimm z. B. diesen langen Satz hier. Ende.")).toEqual(["Nimm z. B. diesen langen Satz hier.", "Ende."]);
    expect(teileText("Am 3. Tag kam das Fieber. Dann nicht mehr.")?.[0]).toBe("Am 3. Tag kam das Fieber.");
    expect(teileText("Sie erkennt 95. Fünf übersieht sie.")?.[0]).toBe("Sie erkennt 95.");
  });
  it("fällt auf den Leerraum zurück", () => {
    expect(teileText("aaa bbb ccc ddd")).toEqual(["aaa bbb", "ccc ddd"]);
    expect(teileText("wort")).toBeNull();
  });
  it("behält ID und Einblendung vorn", () => {
    const [a, b] = teileSzene(demoProjekt().fassungen.youtube.szenen[5]!, "neu")!;
    expect([a.id, b.id, b.einblendung]).toEqual(["y06", "neu", ""]);
    expect(b.bild).toEqual(a.bild);
  });
  it("verschiebt nur innerhalb der Liste", () => {
    expect(verschiebe([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(verschiebe([1, 2, 3], 2, 3)).toEqual([1, 2, 3]);
  });
});

describe("R-41 Prüfung", () => {
  it("meldet jeden Code mit seinem Bezug", () => {
    const p = demoProjekt();
    p.aussagen = [{ id: "a", text: "x", quellenIds: ["weg"], geprueft: false }];
    const [s0, s1] = p.fassungen.youtube.szenen;
    p.fassungen.youtube.szenen = [
      { ...s0!, id: "s0", art: "bild", bild: null },
      { ...s1!, id: "s1", bild: bild({ herkunft: "histologie", kiErzeugt: true, quelle: "Q", rechteGeklaert: false }) },
    ];
    expect(pruefe(p, "youtube").offen.map((o) => [o.code, o.bezug])).toEqual([
      ["aussage_ohne_beleg", "a"], ["aussage_ungeprueft", "a"], ["patientenbezug_offen", null], ["wortlaut_offen", null],
      ["bild_fehlt", "s0"], ["ki_histologie", "s1"], ["histologie_nachweis", "s1"], ["bildrechte_offen", "s1"],
    ]);
    p.fassungen.linkedin.szenen = [];
    expect(pruefe(p, "linkedin").offen[0]).toMatchObject({ code: "keine_szenen", bezug: null });
  });
});

describe("R-42 R-43 Bestätigungen", () => {
  const fertig = () => {
    const p = demoProjekt();
    p.aussagen.forEach((a) => (a.geprueft = true));
    p.quellen.forEach((q) => (q.geprueft = true));
    p.pruefung = { keinPatientenbezug: true, wortlautGelesen: true };
    return p;
  };
  it("hebt neue und geänderte Aussagen auf", () => {
    const alt = fertig();
    const neu = structuredClone(alt);
    neu.aussagen[0]!.quellenIds = ["q2"];
    neu.aussagen.push({ id: "neu", text: "x", quellenIds: [], geprueft: true });
    const e = bestaetigungenVerfallen(alt, neu);
    expect(e.aussagen.filter((a) => !a.geprueft).map((a) => a.id)).toEqual(["f1", "neu"]);
    expect(e.pruefung.wortlautGelesen).toBe(true);
  });
  it("hebt eine Quelle nur bei Titel, Nummer, Stand oder Adresse auf", () => {
    const alt = fertig();
    const neu = structuredClone(alt);
    neu.quellen[0]!.art = "buch";
    neu.quellen[1]!.stand = "2000";
    expect(bestaetigungenVerfallen(alt, neu).quellen.map((q) => q.geprueft)).toEqual([true, false, true, true]);
  });
  it.each<[string, (p: ReturnType<typeof fertig>) => void, boolean]>([
    ["Einblendung", (p) => (p.fassungen.linkedin.szenen[0]!.einblendung = "neu"), false],
    ["Reihenfolge", (p) => p.fassungen.youtube.szenen.reverse(), false],
    ["Zahl", (p) => p.fassungen.youtube.szenen.pop(), false],
    ["Regie", (p) => (p.fassungen.youtube.szenen[0]!.regie = "neu"), true],
  ])("Wortlaut nach Änderung an: %s", (_n, aendern, bleibt) => {
    const alt = fertig();
    const neu = structuredClone(alt);
    aendern(neu);
    expect(bestaetigungenVerfallen(alt, neu).pruefung.wortlautGelesen).toBe(bleibt);
  });
  it("lässt KI-Histologie nicht umetikettieren", () => {
    const alt = demoProjekt();
    alt.fassungen.youtube.szenen[0]!.bild = bild({ herkunft: "histologie", kiErzeugt: true });
    const neu = structuredClone(alt);
    neu.fassungen.youtube.szenen[0]!.bild = bild({ herkunft: "schema", kiErzeugt: false });
    expect(kiHistologieBleibt(alt, neu).fassungen.youtube.szenen[0]!.bild).toMatchObject({ herkunft: "histologie", kiErzeugt: true });
    neu.fassungen.youtube.szenen[0]!.bild = bild({ datei: "anderes.png" });
    expect(kiHistologieBleibt(alt, neu).fassungen.youtube.szenen[0]!.bild!.herkunft).toBe("schema");
  });
});

describe("KI-Antworten", () => {
  const auftrag = (aufgabe: "quellen" | "skript" | "szene", szeneId: string | null = null) => ({ aufgabe, format: "youtube" as const, szeneId });
  let n = 0;
  const id = () => `n${++n}`;

  it("R-31: jedes Objekt im Schema ist geschlossen und vollständig", () => {
    const pruefeSchema = (s: unknown): void => {
      if (typeof s !== "object" || s === null) return;
      const o = s as Record<string, unknown>;
      if (o["type"] === "object") {
        expect(o["additionalProperties"]).toBe(false);
        expect(o["required"]).toEqual(Object.keys(o["properties"] as object));
      }
      Object.values(o).forEach(pruefeSchema);
    };
    Object.values(KI_SCHEMA).forEach(pruefeSchema);
  });
  it("R-19: findet JSON zwischen Text mit Klammern", () => {
    const json = '{"quellen":[{"titel":"A } ``` {","art":"web","registernummer":"","stand":"","url":""}]}';
    expect(leseEingefuegt("quellen", `So {geht} das: ${json} fertig {ok}`).quellen[0]!.titel).toBe("A } ``` {");
    expect(() => leseEingefuegt("quellen", "nichts")).toThrow(expect.objectContaining({ status: 422, code: "ki_antwort_ungueltig" }));
    expect(() => leseEingefuegt("quellen", "{".repeat(50_000))).toThrow();
  });
  it("R-34 R-35: hängt Quellen an, ohne Doppelte, ohne fremde Bestätigung, ohne gefährliche Links", () => {
    const p = demoProjekt();
    const q = (url: string) => ({ titel: "T", art: "web" as const, registernummer: "", stand: "", url, geprueft: true, id: "q1" });
    const neu = uebernehmeKi(p, auftrag("quellen"), { quellen: [q(p.quellen[0]!.url), q("https://example.org/a"), q("https://example.org/a"), q("javascript:alert(1)")] }, id).quellen.slice(p.quellen.length);
    expect(neu.map((x) => [x.url, x.geprueft])).toEqual([["https://example.org/a", false], ["", false]]);
    expect(new Set(neu.map((x) => x.id)).has("q1")).toBe(false);
  });
  it("R-35: entfernt unbekannte Quellen", () => {
    const neu = uebernehmeKi(demoProjekt(), auftrag("skript"), { abschnitte: [{ typ: "fazit", text: "x" }], aussagen: [{ text: "x", quellenIds: ["q1", "erfunden", "q1"] }] }, id);
    expect(neu.aussagen).toMatchObject([{ quellenIds: ["q1"], geprueft: false }]);
  });
  it("R-34: ersetzt eine Szene und behält ID und Bild", () => {
    const p = demoProjekt();
    const szene = { art: "bild" as const, sprechtext: "neu", regie: "", bildidee: "", einblendung: "", standdauer: 0 };
    const neu = uebernehmeKi(p, auftrag("szene", "y06"), { szene }, id).fassungen.youtube.szenen;
    expect(neu[5]).toMatchObject({ id: "y06", sprechtext: "neu", standdauer: 1, bild: p.fassungen.youtube.szenen[5]!.bild });
    expect(neu[4]).toEqual(p.fassungen.youtube.szenen[4]);
  });
  it("R-36: jeder Prompt trägt Thema, Quellen-IDs und Regeln", () => {
    const p = demoProjekt();
    for (const aufgabe of ["quellen", "skript", "szenen", "kurzfassung", "szene"] as const) {
      const { prompt } = kiPrompt(p, { aufgabe, format: "youtube", szeneId: "y01" });
      for (const t of [p.thema.zielgruppe, p.thema.lernziel, p.thema.notizen, "Deutsch", "ID q4", "Registernummer", "Abruffrage", "Patientendaten", "histologisches"]) expect(prompt).toContain(t);
    }
  });
});

describe("Texte", () => {
  it("R-50: kürzt nie, sondern lehnt ab", () => {
    const p = demoProjekt();
    expect(heygenPrompt(p, "youtube").length).toBeLessThanOrEqual(10_000);
    p.fassungen.youtube.szenen[0]!.sprechtext = "x".repeat(9_990);
    expect(() => heygenPrompt(p, "youtube")).toThrow(expect.objectContaining({ status: 422, code: "heygen_limit" }));
  });
  it("R-60: Kapitel beginnen bei null und steigen an", () => {
    const p = demoProjekt();
    p.fassungen.youtube.szenen[1]!.sprechtext = "";
    const { kapitel, beschreibung, kiHinweis } = bauePaket(p, "youtube");
    const zeiten = kapitel.map((k) => k.zeit);
    expect(zeiten[0]).toBe("00:00");
    expect(zeiten).toEqual([...new Set(zeiten)].sort());
    for (const q of p.quellen) for (const t of [q.registernummer, q.stand, q.url]) expect(beschreibung).toContain(t);
    expect(beschreibung).toContain(kiHinweis);
    expect(bauePaket(p, "linkedin").beschreibung).not.toContain("Kapitel");
    p.thema.sprache = "en";
    expect(bauePaket(p, "youtube").kiHinweis).toMatch(/AI-generated/);
  });
  it("R-07: das Demo-Projekt hat die erwarteten Längen", () => {
    const p = demoProjekt();
    expect(gesamtDauer(p.fassungen.linkedin.szenen, "de")).toBe(69);
    expect(gesamtDauer(p.fassungen.youtube.szenen, "de")).toBeGreaterThan(240);
  });
});

describe("R-05 R-03 Form und Einstellungen", () => {
  it("entfernt Unbekanntes und lehnt Falsches ab", () => {
    expect(pruefeProjekt({ ...demoProjekt(), fremd: "<script>" })).not.toHaveProperty("fremd");
    const falsch = (fn: (p: ReturnType<typeof demoProjekt>) => void) => { const p = demoProjekt(); fn(p); return () => pruefeProjekt(p); };
    expect(falsch((p) => (p.quellen[0]!.url = "javascript:alert(1)"))).toThrow(/http/);
    expect(falsch((p) => (p.fassungen.youtube.szenen[5]!.bild!.datei = "../../geheim.png"))).toThrow();
    expect(falsch((p) => (p.fassungen.youtube.szenen[0]!.standdauer = 301))).toThrow();
    expect(falsch((p) => (p.quellen[1]!.id = "q1"))).toThrow(/doppelt/);
    expect(falsch((p) => (p.thema.titel = "  "))).toThrow(/leer/);
  });
  it("gibt der Umgebung Vorrang, auch wenn sie leer ist", () => {
    const k = ladeKonfiguration({ AVATORIUM_PORT: "5000", HEYGEN_API_KEY: "" }, { AVATORIUM_PORT: "6000", HEYGEN_API_KEY: "geheim", HEYGEN_USD_PER_MINUTE: "1,5" });
    expect(k).toMatchObject({ port: 5000, heygenSchluessel: "", usdProMinute: 1.5, claude: "claude", kiTimeoutMs: 600_000, heygenBasis: "https://api.heygen.com" });
    expect(() => ladeKonfiguration({ AVATORIUM_PORT: "abc" }, {})).toThrow(/AVATORIUM_PORT/);
  });
});
