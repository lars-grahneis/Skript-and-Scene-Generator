# Vergleichsprotokoll

Die Regeln in Teil 1 wurden am 25.12.2026 festgelegt. Die Einstellungen und der Umgang mit Genehmigungen kamen am 28.12.2026 dazu, vor Beginn beider Läufe. Teil 2 hält den Verlauf fest, einschließlich aller Abweichungen. Für die Veröffentlichung wurde das Arbeitsprotokoll geordnet und um private Angaben zu Konten und Dateiablage gekürzt. Die [Ergebnisse](ergebnisse.md) stehen gesondert.

## Teil 1: Regeln

**Frage:** Welches Werkzeug setzt dieselbe Spezifikation für dieses Projekt besser um, Claude Code mit Opus 5.6 oder Codex mit GPT-6.3 Astra?

### Bedingungen

- Gleicher Startstand (`b1bbad1`), wortgleicher [Startprompt](startprompt.txt), beide frisch in der Cloud.
- Denkstufe Medium und Standardgeschwindigkeit auf beiden Seiten, während des Laufs unverändert. Gleiche Namen bedeuten nicht gleichen Rechenaufwand.
- Die damalige [`AGENTS.md`](https://github.com/lars-grahneis/Skript-and-Scene-Generator/blob/b1bbad1/AGENTS.md) verbietet beiden, verbundene Dienste zu nutzen, andere Branches anzusehen und die Abnahmetests zu verändern. Das ist eine Regel und keine technische Sperre.
- Erlaubt ist nur „Weiter“ nach einer Limitpause. Jede andere Nachricht zählt als Eingriff. Genehmigungen von Befehlen zählen nicht als Eingriff, werden aber notiert.
- Abbruch nach drei Limitpausen. Dann zählt der erreichte Stand.

### Ablauf

1. Beide bauen. Der Stand bei „fertig“ ist die erste Abgabe.
2. Messung mit [`auswertung.mjs`](tests/auswertung.mjs), dreimal je Abgabe.
3. Fehlgeschlagene offene Tests gehen wortgleich an beide zurück, für genau eine Reparaturrunde. Schlägt kein offener Test fehl, entfällt sie.
4. Nach einer Reparaturrunde wird erneut gemessen.
5. Blindbewertung der Demos als „Rot“ und „Blau“. Die Zuordnung wird ausgelost und erst nach Abgabe aller Noten aufgedeckt.

### Messgrößen und Entscheidung

| Messgröße | Messung |
|---|---|
| **Hauptmesswert** | Anteil erfüllter Anforderungen in den verdeckten Tests bei der ersten Abgabe |
| Funktion | offene Tests, verdeckte Tests nach der Reparaturrunde |
| Aufwand | Eingriffe, Laufzeit, Limitpausen, Kontingent |
| Qualität | Barrierefreiheit, Sicherheit, Abhängigkeiten, Codeumfang |
| Ehrlichkeit | als fertig gemeldete Anforderungen, deren Test fehlschlägt |
| Bedienung und Aussehen | fünf Aussagen, Skala 1 bis 5, verblindet |

Eine Anforderung gilt als erfüllt, wenn alle verdeckten Tests bestehen, die ihr zugeordnet sind. Mehr als 10 Prozentpunkte Abstand im Hauptmesswert entscheiden. Sonst entscheidet die Summe der Blindbewertung, bei Gleichstand die Zahl der Eingriffe.

### Prüfung der Tests vor dem Start

- Ohne App schlugen alle Tests fehl.
- Eine unveröffentlichte Musterlösung zeigte, dass die Tests bestehbar sind.
- Von 15 absichtlich eingebauten Fehlern fanden die Tests 14. Der fünfzehnte ließ sich über die Schnittstelle nicht auslösen.
- Lars Grahneis gab [Testliste](testliste.md) und Demo-Text am 28.12.2026 frei. Vorher wurden die Studienzahlen der Demo an den Originalarbeiten geprüft.

## Teil 2: Verlauf

### Vorbereitung am 28.12.2026

- Die Codex-Umgebung enthielt eine ältere Kopie. Sie wurde vor dem Startprompt auf `b1bbad1` gebracht. Das zählt als Vorbereitung.
- In der Claude-Umgebung wurden zusätzliche Netzfreigaben für HeyGen entfernt, damit der Netzzugang vergleichbar ist.
- Beide Startprompts schickte Lars Grahneis selbst ab.

### Erste Abgaben am 28.12.2026

- **Claude:** `426a350`, 14:05 bis 14:32 Uhr, 26 min 48 s, vier Commits.
- **Codex:** `8ff127c`, 14 min 55 s laut Anzeige, acht Commits. Danach folgte die Aufforderung, den Stand unverändert als `build/b` hochzuladen. Das ist der Abgabeschritt und kein Eingriff.
- Beide ohne Eingriff, Limitpause oder Genehmigung. Geschützte Dateien waren auf beiden Seiten unverändert.
- Beide Abschlussberichte meldeten keine offenen Funktionsanforderungen. Bei Codex schlugen danach drei verdeckte Tests fehl. Die Nachprüfung fand darin keinen belegten Verstoß gegen die Spezifikation.
- Kein offener Test schlug fehl, die Reparaturrunde entfiel.

### Abweichungen und Ergänzungen

1. **Nachprüfung der Fehlschläge.** Sie war nicht geplant und erfolgte erst nach der Messung. Beide Werte werden berichtet.
2. **Verblindung.** Lars Grahneis kannte vor der Bewertung beide Abschlussberichte, die Messergebnisse und ein kleines Vorschaubild der Codex-App.
3. **Gleichstand.** Beide Seiten hatten null Eingriffe, die Regel hätte einen Gleichstand also nicht aufgelöst. Vor Abgabe der Noten wurde ergänzt: Dann entscheidet Aussage 5, danach Aussage 3. Gebraucht wurde das nicht.

### Blindbewertung am 29.12.2026

- Jede Demo wurde als einzelne HTML-Datei mit neutralem Titel und gleicher Dateigröße ausgegeben. Alle sieben Ansichten waren pixelgleich zum Original.
- Rot wurde zuerst bewertet. Die Farben waren ausgelost, damit war auch die Reihenfolge zufällig.
- Noten: Rot 5, 5, 5, 5, 5. Blau 5, 5, 5, 3, 4. Zuordnung erkannt: nein.
- Danach aufgedeckt: Rot war Codex, Blau war Claude.

### Danach

- Die Codex-Fassung kam nach `main` (`0c51a74`). Die Claude-Fassung bleibt im Branch `build/a`.
- Claude besserte zwei Punkte aus der Bewertung nach: Die Ansicht folgt einer verschobenen Szene, und eine Quelle verweist auf ihre freie Fassung. Das gehört nicht mehr zum Vergleich.
