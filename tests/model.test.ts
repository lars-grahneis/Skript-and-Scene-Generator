import { test } from "node:test";
import assert from "node:assert/strict";
import example from "../demo/projekt.json";
import { project, seconds, split, invalidate, review } from "../src/model";
import { packet, prompt } from "../src/publish";

test("Duration respects language, whitespace and silent stills", () => {
  const p = project.parse(example),
    s = p.fassungen.youtube.szenen[0];
  assert.equal(
    p.fassungen.linkedin.szenen.reduce((n, x) => n + seconds(x, "de"), 0),
    69,
  );
  s.sprechtext = " Wort\n\t".repeat(130);
  assert.equal(seconds(s, "de"), 60);
  assert.equal(seconds(s, "en"), 52);
  s.sprechtext = " ";
  assert.equal(seconds(s, "de"), 0);
  s.art = "bild";
  assert.equal(seconds(s, "de"), s.standdauer);
});
test("Splitting prefers punctuation and preserves words", () => {
  assert.deepEqual(split("Kurz. Ein zweiter langer Satz"), [
    "Kurz.",
    "Ein zweiter langer Satz",
  ]);
  assert.deepEqual(split("eins zwei drei vier"), ["eins zwei", "drei vier"]);
  assert.equal(split("eins"), null);
});
test("Approval follows content edits across both formats", () => {
  const p = project.parse(example);
  p.pruefung.wortlautGelesen = true;
  p.aussagen[0].geprueft = true;
  p.quellen[0].geprueft = true;
  const copy = structuredClone(p);
  copy.fassungen.linkedin.szenen.reverse();
  copy.quellen[0].stand = "neu";
  copy.aussagen[0].quellenIds = [];
  invalidate(p, copy);
  assert.equal(copy.pruefung.wortlautGelesen, false);
  assert.equal(copy.quellen[0].geprueft, false);
  assert.equal(copy.aussagen[0].geprueft, false);
  assert(
    review(copy, "youtube").offen.some((o) => o.code === "aussage_ohne_beleg"),
  );
});
test("Publishing preserves scripts, timestamps and disclosure language", () => {
  const p = project.parse(example);
  p.thema.sprache = "en";
  const pack = packet(p, "youtube");
  assert.match(pack.kiHinweis, /AI-generated/);
  assert(pack.kapitel.every((k, i) => !i || k.zeit > pack.kapitel[i - 1].zeit));
  const first = p.fassungen.youtube.szenen[0];
  first.regie = "A".repeat(13000);
  assert(prompt(p, "youtube").includes(first.sprechtext));
  first.sprechtext = "B".repeat(10001);
  assert.throws(() => prompt(p, "youtube"), { code: "heygen_limit" });
});
