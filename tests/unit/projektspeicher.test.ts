import { beforeEach, describe, expect, it, vi } from "vitest";
import { naechsterStand } from "../../shared/bestaetigungen.ts";
import { AppFehler } from "../../shared/fehler.ts";
import { pruefeProjekt } from "../../shared/schema.ts";
import type { Projekt } from "../../shared/typen.ts";
import type { Dienst } from "../../web/src/dienst/typ.ts";
import { ProjektSpeicher } from "../../web/src/projektspeicher.ts";
import { demoProjekt } from "./hilfe.ts";

/** Verhält sich beim Speichern wie der Server. */
function gegenstelle() {
  const z = { stand: demoProjekt(), puts: 0, fehler: null as Error | null, vorAntwort: () => {} };
  const dienst = {
    laden: async () => structuredClone(z.stand),
    speichern: async (p: Projekt) => {
      z.puts++;
      if (z.fehler) throw z.fehler;
      if (p.revision !== z.stand.revision) throw new AppFehler(409, "veraltet", "veraltet");
      z.stand = naechsterStand(z.stand, pruefeProjekt(structuredClone({ ...p, renders: z.stand.renders })));
      const antwort = structuredClone(z.stand);
      z.vorAntwort();
      return antwort;
    },
  } as unknown as Dienst;
  return { z, dienst };
}
const notiz = (t: string) => (p: Projekt): Projekt => ({ ...p, thema: { ...p.thema, notizen: t } });
const sprich = (t: string) => (p: Projekt): Projekt => ({ ...p, fassungen: { ...p.fassungen, youtube: { szenen: p.fassungen.youtube.szenen.map((s, i) => (i ? s : { ...s, sprechtext: t })) } } });
const gelesen = (p: Projekt): Projekt => ({ ...p, pruefung: { ...p.pruefung, wortlautGelesen: true } });

describe("R-81 Speichern ohne Knopfdruck", () => {
  let g: ReturnType<typeof gegenstelle>;
  let s: ProjektSpeicher;
  beforeEach(() => { g = gegenstelle(); s = new ProjektSpeicher(g.dienst, g.z.stand); });

  it("speichert nach kurzer Pause und meldet den Status", async () => {
    vi.useFakeTimers();
    s.aendere(notiz("a"));
    expect(s.lies().status).toBe("speichert");
    await vi.advanceTimersByTimeAsync(600);
    vi.useRealTimers();
    expect(s.lies().status).toBe("gespeichert");
    expect(g.z.stand.thema.notizen).toBe("a");
  });

  it("speichert eine Bestätigung nach einer Änderung im zweiten Durchgang", async () => {
    s.aendere(sprich("Neu."));
    s.aendere(gelesen);
    expect(await s.speichere()).toBe(true);
    expect(g.z.puts).toBe(2);
    expect(g.z.stand.pruefung.wortlautGelesen).toBe(true);
  });

  it("hebt eine Bestätigung auf, wenn danach geändert wird", async () => {
    s.aendere(gelesen);
    s.aendere(sprich("Neu."));
    await s.speichere();
    expect(s.lies().projekt.pruefung.wortlautGelesen).toBe(false);
    expect(g.z.stand.pruefung.wortlautGelesen).toBe(false);
  });

  it("behält Eingaben, die während des Speicherns entstehen", async () => {
    s.aendere(notiz("a"));
    g.z.vorAntwort = () => { g.z.vorAntwort = () => {}; s.aendere(notiz("ab")); };
    await s.speichere();
    expect(g.z.stand.thema.notizen).toBe("ab");
  });

  it("führt getrennte Änderungen zusammen und fragt bei echtem Konflikt", async () => {
    g.z.stand = naechsterStand(g.z.stand, sprich("Fremd.")(g.z.stand));
    s.aendere(notiz("meins"));
    expect(await s.speichere()).toBe(true);
    expect([g.z.stand.thema.notizen, g.z.stand.fassungen.youtube.szenen[0]!.sprechtext]).toEqual(["meins", "Fremd."]);

    g.z.stand = naechsterStand(g.z.stand, notiz("fremd")(g.z.stand));
    s.aendere(notiz("wieder meins"));
    expect(await s.speichere()).toBe(false);
    expect(s.lies()).toMatchObject({ status: "fehler", projekt: { thema: { notizen: "wieder meins" } } });
    expect(g.z.stand.thema.notizen).toBe("fremd");
    s.loeseKonflikt("meiner");
    expect(await s.speichere()).toBe(true);
    expect(g.z.stand.thema.notizen).toBe("wieder meins");
  });

  it("verliert bei einem Fehler nichts und speichert danach weiter", async () => {
    g.z.fehler = new AppFehler(400, "ungueltig", "Titel fehlt.");
    s.aendere(notiz("bleibt"));
    expect(await s.speichere()).toBe(false);
    expect(s.lies()).toMatchObject({ status: "fehler", projekt: { thema: { notizen: "bleibt" } } });
    expect(s.lies().fehler).toContain("Titel fehlt.");
    g.z.fehler = null;
    expect(await s.speichere()).toBe(true);
    expect(s.lies().fehler).toBeNull();
  });

  it("übernimmt ein KI-Ergebnis neben offenen Eingaben", async () => {
    const server = naechsterStand(g.z.stand, sprich("KI.")(g.z.stand));
    g.z.stand = server;
    s.aendere(notiz("offen"));
    s.uebernehme(structuredClone(server));
    expect(s.lies().projekt).toMatchObject({ revision: server.revision, thema: { notizen: "offen" } });
    expect(await s.speichere()).toBe(true);
  });
});
