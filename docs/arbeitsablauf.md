# Arbeitsablauf: von der Idee zur geprüften App

Das Projekt hat zwei Teile: eine App für Lehrvideos mit Avatar und einen kontrollierten Vergleich zweier KI-Werkzeuge beim Bau dieser App.

## 1. App bauen und prüfen

| Schritt | Ergebnis |
|---|---|
| Ziel und Grenzen klären | Entscheidungen zu Zielgruppe, Formaten, Datenschutz und Kosten |
| Anforderungen nummerieren | [Spezifikation](SPEC.md) mit R-01 bis R-98 |
| Arbeitsregeln festlegen | [`AGENTS.md` der Bauphase](https://github.com/lars-grahneis/Skript-and-Scene-Generator/blob/b1bbad1/AGENTS.md), gleich für beide Werkzeuge |
| Tests vor dem Bau schreiben | [offene Abnahmetests](../tests/acceptance/README.md) und [verdeckte Tests](vergleich/testliste.md) |
| Tests selbst prüfen | Musterlösung und absichtlich eingebaute Fehler |
| Regeln einfrieren | [Protokoll](vergleich/protokoll.md) mit Messgröße und Entscheidungsregel |
| Zweimal unabhängig bauen | Branches `build/a` und `build/b` |
| Messen und blind bewerten | [Ergebnisse und Grenzen](vergleich/ergebnisse.md) |
| Eine Fassung weiterführen | `main`, mit Nachbesserungen aus der Bewertung |

**Rollen:** Lars Grahneis hat Ziele, Freigaben, Blindbewertung und Entscheidungen verantwortet. Claude hat Spezifikation, Tests, Auswertung und diese Dokumentation erstellt. Claude Code und Codex haben je eine Fassung der App gebaut.

## 2. Lehrvideo erstellen

Thema → Quellen → Skript → Szenen → Prüfung → Video → Lernlog. Drei Punkte sichern die Qualität:

- Jede Fachaussage ist mit einer Quelle verknüpft oder als „ohne Beleg“ markiert.
- Die Übergabe an HeyGen ist gesperrt, bis jede Aussage einzeln bestätigt, der Patientenbezug ausgeschlossen und die Bildrechte geklärt sind.
- KI-erzeugte Histologie lässt sich nicht freigeben.

Die einzelnen Schritte beschreibt [Vom Lernziel zur Veröffentlichung](erstes-video.md), die Einrichtung [Avatar und Stimme](avatar-anlegen.md).

## 3. Was noch aussteht

- Ein Durchlauf mit den echten Diensten. Bisher liefen alle Tests mit Nachbildungen.
- Das erste veröffentlichte Video.

## Was sich für das nächste Mal ergibt

- **Tests auch an einer zweiten, fremden Lösung erproben.** Die eigene Musterlösung deckte nicht auf, dass drei Tests zu eng waren.
- **Meldungen nach ihrem Sinn prüfen und nicht nach einer Formulierung,** solange die Spezifikation keinen Wortlaut vorgibt.
- **Vorab festlegen, wie Fehlschläge nachgeprüft werden,** und auch eine Stichprobe bestandener Tests ansehen.
- **Abschlussberichte bis zur Blindbewertung zurückhalten.**
- **Einen Gleichstand vorab vollständig regeln.**
