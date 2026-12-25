import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { APP } from "./helfer.mjs";

const lies = (p) => readFileSync(join(APP, p), "utf8");

test("R-02 Befehle sind vorhanden", () => {
  const { scripts = {} } = JSON.parse(lies("package.json"));
  for (const s of ["build", "start", "build:demo", "test", "typecheck", "lint", "doctor"]) assert.ok(scripts[s], s);
  assert.ok(existsSync(join(APP, "package-lock.json")));
});

test("R-95 R-96 R-98 Dokumente, Lizenz und Angaben", () => {
  for (const d of ["README.md", "README.de.md", "docs/avatar-anlegen.md", "docs/erstes-video.md", "LICENSE", ".env.example"]) assert.ok(existsSync(join(APP, d)), d);
  assert.match(lies("LICENSE"), /MIT License/);
  assert.ok(lies("README.de.md").includes("Lars Grahneis, Assistenzarzt Pathologie, Universitätsklinikum des Saarlandes (UKS), Homburg"));
  assert.ok(lies("README.de.md").includes("Privates Projekt, kein Angebot des UKS."));
});

test("R-97 Workflows für Prüfung und Pages", () => {
  const ordner = join(APP, ".github/workflows");
  const alle = readdirSync(ordner).map((d) => readFileSync(join(ordner, d), "utf8"));
  assert.ok(alle.some((w) => w.includes("deploy-pages") && w.includes("workflow_dispatch")));
  assert.ok(alle.some((w) => w.includes("typecheck") && w.includes("lint")));
});
