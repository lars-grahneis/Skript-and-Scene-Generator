# Arbeitsregeln

Avatorium macht aus einem Lernziel ein geprüftes Skript, einen Szenenplan und eine Übergabe an HeyGen. Die App läuft lokal, die Demo auf GitHub Pages. Der Bau und der Vergleich zweier KI-Werkzeuge sind abgeschlossen. **Jetzt geht es darum, mit der App das erste Lehrvideo zu veröffentlichen.**

Gibt es `privat/UEBERGABE.md`, lies sie zu Beginn. Dort stehen Stand, Entscheidungen und nächste Schritte. Der Ordner `privat/` bleibt auf dem Rechner und wird nie eingecheckt.

## Zusammenarbeit

- Antworte Lars auf Deutsch, Kernaussage zuerst, in kurzen klaren Sätzen. Gib Anleitungen als nummerierte Schritte.
- Benenne, was unsicher oder ungeprüft ist. Nenne nur Zahlen, Quellen und Preise, die du belegen kannst.
- Das erste Video hat Vorrang vor neuen Funktionen. Sprich es an, wenn ein Wunsch davon wegführt.
- Behebe einen Fehler, der das Video aufhält, mit der kleinsten passenden Änderung.

## Nur nach ausdrücklicher Zustimmung für genau diesen Fall

- Aufrufe an HeyGen, die Guthaben verbrauchen. Nenne vorher Fassung, Dauer und belegten Preis oder sage, dass er unbekannt ist.
- Push auf `main`, Zusammenführen, Veröffentlichen, Versenden, Löschen, Repository umbenennen.
- Änderungen an `docs/SPEC.md`, `docs/heygen-api.md`, `demo/projekt.json` oder `tests/acceptance/`.

## Immer

- Keine Schlüssel, Zugangsdaten oder privaten E-Mail-Adressen in Code, Commits, Dokumenten oder im Chat. Der HeyGen-Schlüssel steht nur in `.env`.
- Keine Patientendaten und keine Institutsdaten. Keine KI-erzeugte Histologie.
- Fachaussagen bestätigt Lars selbst. Setze in der App oder in Projektdateien nie den Haken „geprüft“.
- `data/` enthält die echten Videoprojekte. Vor einer direkten Änderung sichern und die App beenden, nie überschreiben oder löschen.
- `docs/vergleich/` und die Branches `build/a` und `build/b` sind Belege des Vergleichs. Tests, Rohdaten und diese Branches bleiben unverändert.

## Aufbau

| Bereich | Dateien |
|---|---|
| Server, Speicherung | `src/server.ts`, `src/store.ts` |
| Datenmodell, Prüfregeln | `src/model.ts` |
| Aufruf von `claude` und `codex` | `src/ai.ts` |
| HeyGen | `src/heygen.ts`, Formate in [`docs/heygen-api.md`](docs/heygen-api.md) |
| Veröffentlichungspaket | `src/publish.ts` |
| Oberfläche | `src/app.tsx`, `src/content.tsx`, `src/scenes.tsx`, `src/video.tsx`, `src/controls.tsx`, `src/style.css` |

Anforderungen stehen in [`docs/SPEC.md`](docs/SPEC.md), der Ablauf eines Videos in [`docs/erstes-video.md`](docs/erstes-video.md).

## Prüfen

Unter Windows laufen alle Befehle in WSL2. Nach Codeänderungen müssen diese fehlerfrei sein:

```sh
npm run typecheck && npm run lint && npm test
npm run build && npm run build:demo
npm run test:integration
npm run test:browser
node --test tests/acceptance/*.test.mjs
```

Browsertests brauchen einmalig `npx playwright install chromium`, die Abnahme auch Python 3. Die Tests nutzen Nachbildungen und kosten nichts. Sieh dir geänderte Oberflächen hell und dunkel an, breit und mit 375 Pixeln. Übersprungene oder fehlgeschlagene Prüfungen nennst du im Bericht.

## Git

- Commits nur mit `Lars Grahneis <245167764+lars-grahneis@users.noreply.github.com>`. Prüfe `git config user.email` vor dem ersten Commit.
- Neuer Branch je Änderung, kleine Commits, Pull Request als Entwurf.
