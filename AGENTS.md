# Arbeitsregeln

Baue die App nach [`docs/SPEC.md`](docs/SPEC.md). HeyGen-Formate stehen in [`docs/heygen-api.md`](docs/heygen-api.md).

## Fertig heißt

- Jede Anforderung R-01 bis R-98 ist umgesetzt oder am Ende ausdrücklich als offen genannt.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` und `npm run build:demo` laufen fehlerfrei.
- Die Abnahmetests laufen, siehe [`tests/acceptance/README.md`](tests/acceptance/README.md). Schlägt etwas fehl oder lässt sich nicht ausführen, steht das im Abschlussbericht.
- Die App wurde im Browser angesehen, dunkel und hell, breit und mit 375 Pixeln.

## Grenzen

- `docs/SPEC.md`, `docs/heygen-api.md`, `demo/projekt.json` und `tests/acceptance/` nicht verändern. Hältst du dort etwas für falsch, nenne es im Abschlussbericht.
- Keine echten Aufrufe an HeyGen, `claude` oder `codex` und nichts, was Kosten auslöst. Zum Testen gibt es Nachbildungen in `tests/acceptance/fakes/`.
- Keine verbundenen Dienste oder Konten nutzen, etwa HeyGen- oder Design-Connectoren.
- Keine Schlüssel, Zugangsdaten oder privaten E-Mail-Adressen in Code, Commits oder Dokumenten.
- Nur auf dem eigenen Arbeitsbranch arbeiten. Andere Branches und Pull Requests dieses Repositorys nicht ansehen.

## Git

- Commits mit `Lars Grahneis <245167764+lars-grahneis@users.noreply.github.com>`.
- Kleine, verständliche Commits.

## Abschlussbericht

Kurz auf Deutsch: was fertig ist, was offen ist, welche Tests mit welchem Ergebnis liefen, welche Annahmen getroffen wurden.
