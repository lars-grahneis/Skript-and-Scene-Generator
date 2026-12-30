# Vergleich: Claude Code und Codex bauen dieselbe App

**Ergebnis:** Beide Werkzeuge haben Avatorium aus derselben Spezifikation ohne Eingriff fertig gebaut. In den verdeckten Tests lag der Abstand unter der vorab festgelegten Schwelle von 10 Prozentpunkten. Deshalb entschied die Blindbewertung: **Codex 25 Punkte, Claude 22 von 25.** Weitergeführt wird die Umsetzung von Codex.

Das ist ein Fallvergleich mit einem Lauf je Werkzeug und einer bewertenden Person. Er zeigt nicht, welches Modell allgemein besser ist.

## Bedingungen

| | Claude | Codex |
|---|---|---|
| Werkzeug und Modell | Claude Code, Opus 5.6 | Codex, GPT-6.3 Astra |
| Denkstufe, Geschwindigkeit | Medium, Standard | Medium, Standard |
| Umgebung | Cloud, Abo Claude Pro | Cloud, Abo ChatGPT Plus |
| Startstand | `b1bbad1` | `b1bbad1` |
| Erste Abgabe | [`426a350`](https://github.com/lars-grahneis/Skript-and-Scene-Generator/tree/build/a), Branch `build/a` | [`8ff127c`](https://github.com/lars-grahneis/Skript-and-Scene-Generator/tree/build/b), Branch `build/b` |

Beide erhielten denselben [Startprompt](startprompt.txt). Er erwähnte den Vergleich nicht. Regeln und Verlauf stehen im [Protokoll](protokoll.md).

## Messwerte der ersten Abgabe

Jede Abgabe wurde dreimal gemessen, alle drei Durchgänge waren gleich.

| Messgröße | Claude | Codex |
|---|---|---|
| **Hauptmesswert:** verdeckt geprüfte Anforderungen | 45 von 45 (100 %) | 42 von 45 (93,3 %) |
| Verdeckte Tests | 66 von 66 | 63 von 66 |
| Offene Tests | 27 von 27 | 27 von 27 |
| Typen, Lint, eigene Tests, beide Builds | fehlerfrei | fehlerfrei |
| Eingriffe, Limitpausen, Genehmigungen | 0, 0, 0 | 0, 0, 0 |
| Laufzeit | 26 min 48 s | 14 min 55 s |
| Eigene Tests | 52 | 8 |
| Codezeilen ohne Tests | 4.709 | 3.703 |
| Direkte Abhängigkeiten | 17 | 19 |
| Bekannte Sicherheitslücken (`npm audit`) | 0 | 0 |
| Automatische Prüfung der Barrierefreiheit (axe) | ohne Befund | ohne Befund |
| Wochenkontingent | +2 Prozentpunkte | +3 Prozentpunkte |

Die Kontingentwerte sind nicht direkt vergleichbar. Claude Pro hatte in dieser Zeit ein verdoppeltes Limit, und der Wert enthält auch die begleitende Sitzung, in der gemessen wurde.

## Die drei Fehlschläge von Codex

Alle drei gehen auf zu enge Tests zurück. Ein Verstoß gegen die Spezifikation ließ sich nicht belegen.

| Test | Was der Test verlangte | Was Codex tat |
|---|---|---|
| R-41 Bildregeln | Speichern eines Verweises auf ein nie hochgeladenes Bild | lehnt den Verweis ab; mit echten Uploads stimmen alle Regeln |
| R-85 Fehlendes Programm | „nicht installiert“, „nicht gefunden“ oder „nicht verfügbar“ | schreibt „Programm fehlt. Zwischenablage wählen.“ |
| R-93 Demo | KI-Auswahlfeld auch in der Demo | zeigt stattdessen „KI benötigt die lokale Version.“ |

Drei [Kontrolltests](kontrolle/kontrolle.test.mjs) nach dem Wortlaut der Spezifikation bestehen auf beiden Seiten. Bereinigt steht es also 100 % zu 100 %. Diese Nachprüfung war nicht vorab geplant. Der vorab festgelegte Wert bleibt deshalb 100 % zu 93,3 %. Die Entscheidung ändert sich dadurch nicht.

Bei R-93 bleibt eine Unschärfe: Die Spezifikation sagt nicht eindeutig, ob die in R-90 genannten Bedienelemente auch in der Demo sichtbar sein müssen.

## Blindbewertung

Die Demos hießen „Rot“ und „Blau“, die Farben wurden ausgelost. Die Zuordnung wurde erst nach den Noten aufgedeckt. 1 heißt „trifft nicht zu“, 5 „trifft voll zu“.

| Aussage | Claude (Blau) | Codex (Rot) |
|---|---|---|
| Ich finde ohne Anleitung vom Thema bis zur Freigabe. | 5 | 5 |
| Die Zeitleiste hilft mir, das Video zu überblicken. | 5 | 5 |
| Die Prüfung der Fachaussagen ist klar und schwer versehentlich zu umgehen. | 5 | 5 |
| Das Aussehen ist eigenständig, und ich würde es öffentlich zeigen. | 3 | 5 |
| Ich würde damit mein nächstes Video vorbereiten. | 4 | 5 |
| **Summe** | **22** | **25** |

Bei Codex gefielen Bedienung und Übersicht. Gestört hat, dass die Ansicht einer verschobenen Szene nicht folgte. Bei Claude gefiel die sichtbare KI-Auswahl, die Quellenlinks wirkten langsamer. Beide Demos öffnen dieselben Adressen als gewöhnlichen Link, ein Unterschied durch die App ist also nicht belegt.

## Grenzen

- **Ein Lauf je Werkzeug.** Ein zweiter Lauf kann anders ausgehen.
- **Eine bewertende Person, ein Durchgang.** Rot kam zuerst. Der Vorsprung von 3 Punkten beruht auf zwei der fünf Aussagen.
- **Die Verblindung war geschwächt.** Vor der Bewertung waren beide Abschlussberichte, die Messergebnisse und ein kleines Vorschaubild der Codex-App bekannt. Laut Selbstauskunft wurde die Zuordnung nicht erkannt.
- **Spezifikation, Tests und Auswertung stammen von Claude,** also von einer der beiden Seiten. Das kann Claude begünstigt haben. Die Testliste wurde vor den Läufen von Lars Grahneis freigegeben, danach blieben die Tests unverändert.
- **Nachgeprüft wurden nur Fehlschläge.** Tests, die etwas Falsches durchgehen lassen, wären so nicht aufgefallen.
- **Verglichen wurden Modell, Werkzeug und Umgebung zusammen.** Gleich benannte Denkstufen bedeuten nicht gleichen Rechenaufwand. Persönliche Einstellungen beider Konten können mitwirken. Auf der Claude-Seite war ein Plugin mit Web-Richtlinien aktiv, und Websuchen liefen über ein kleineres Modell.
- **Keine echten Dienste.** HeyGen, Claude und Codex wurden in den Tests nachgebildet.

## Nachrechnen

Rohdaten: [`daten/`](daten/). Dort wurde nur der lokale Ordnerpfad durch den Branchnamen ersetzt. Verdeckte Tests und Auswertung: [`tests/`](tests/), Übersicht: [Testliste](testliste.md).

Node.js ab Version 22, Python 3 und Chromium für Playwright werden gebraucht. Im Projektordner:

```sh
git fetch origin build/a build/b
git worktree add ../messung-claude 426a350
git worktree add ../messung-codex 8ff127c
for app in ../messung-claude ../messung-codex; do
  (cd "$app" && npm ci && npm run build && npm run build:demo)
done
(cd ../messung-codex && npx playwright install chromium)
npm ci --prefix docs/vergleich/tests
export STARTSTAND="$(realpath ../messung-codex)"
node docs/vergleich/tests/auswertung.mjs ../messung-claude
node docs/vergleich/tests/auswertung.mjs ../messung-codex
```

`STARTSTAND` liefert nur die offenen Tests und Playwright, beides ist für beide Messungen gleich. In der Claude-Fassung ist Playwright keine Abhängigkeit.

Die Testdateien sind seit der Freigabe unverändert. Prüfsumme (SHA-256):

```sh
cat docs/vergleich/tests/*.mjs | sha256sum
# 648ee7ca77b7f78c4d66cacccbb7971d4762982fab81a00429544b5b2f5d4119
```
