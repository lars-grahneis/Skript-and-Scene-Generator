# Avatorium

[English](README.md) · [Spezifikation](docs/SPEC.md) · [MIT](LICENSE)

Aus einem Lernziel entsteht ein Lehrvideo. Du ordnest jeder Fachaussage Quellen zu, planst Szenen für YouTube und LinkedIn und prüfst den Wortlaut und die Bildrechte vor der Übergabe an HeyGen. Die Oberfläche ist deutsch. Videos können deutsch oder englisch sein.

**[Demo öffnen](https://lars-grahneis.github.io/Skript-and-Scene-Generator/)**, ohne Konto direkt im Browser. KI- und HeyGen-Aufrufe sind dort abgeschaltet.

![Zeitleiste im hellen Design](docs/screenshots/light-1440.png)
[Dunkles Design](docs/screenshots/dark-1440.png) · [Mobilansicht](docs/screenshots/dark-375.png)

## Schnellstart

Du brauchst Node.js ab Version 22 und npm. Führe unter Windows alle Befehle und optionalen KI-Programme in derselben WSL2-Distribution aus.

```sh
npm ci
npm run doctor
npm run build
npm start
```

Öffne [Avatorium](http://127.0.0.1:4317). Manuelles Arbeiten ist ohne Konto möglich. Für optionale Einstellungen kopiere [.env.example](.env.example) nach `.env` und starte neu. Umgebungsvariablen haben Vorrang. Nutze pro Datenordner einen Server. Sichere den ganzen Ordner einschließlich Medien und Renderanfragen. Lege ihn außerhalb der Build-Ordner ab.

[Avatar und Stimme einrichten](docs/avatar-anlegen.md) · [Erstes Video veröffentlichen](docs/erstes-video.md)

## Datenschutz, Abos und Grenzen

- Der Server lauscht auf dem lokalen Rechner. Die Dateien in `data/` sind unverschlüsselt. Gib den Server nicht im Netz frei. Verwende keine Patientendaten oder vertraulichen Inhalte. Prüfe Bildmetadaten vor dem Import.
- Claude und Codex verwenden die Anmeldung ihrer jeweiligen Kommandozeilenprogramme. Installiere sie separat, prüfe die Abobedingungen, Abrechnung und Nutzungslimits und melde dich mit einem geeigneten Abo an. Avatorium entfernt gängige API-Schlüsselvariablen vor dem Start. KI-Aufträge können Notizen, Quellen und Entwürfe an den Anbieter übermitteln. Bei der Zwischenablage steuerst du die Weitergabe selbst.
- HeyGen rechnet über ein eigenes API-Guthaben ab. Hinterlege HEYGEN_API_KEY nur lokal. HEYGEN_USD_PER_MINUTE dient der Schätzung. Die Bestätigung übermittelt Inhalte und benötigte Bilder und kann Kosten auslösen. Prüfe unklare Aufträge zuerst bei HeyGen. Eine Wiederholung nutzt den ursprünglichen Schlüssel innerhalb von 24 Stunden.
- Die Prüfung dokumentiert deine Entscheidungen. Evidenz, Einwilligungen und medizinische Richtigkeit beurteilst du selbst. Die Dauer ist geschätzt. Die Tests verwenden Nachbildungen der Dienste. Das Verhalten der echten Anbieter kann abweichen. Ergänze Einblendungen im Studio-Video und lade Videos manuell hoch.

## Demo und Tests

`npm run build:demo` erzeugt die statische Demo in `dist-demo/`. Stelle diesen Ordner über einen statischen HTTP-Server bereit. Beim Neuladen verfallen Änderungen. Für GitHub Pages wähle GitHub Actions als Quelle und starte den Workflow von Hand im Standardbranch.

Die [Prüfbefehle](README.md#demo-and-checks) benötigen für die vollständige Abnahme auch Python 3 und Playwright mit Chromium.

## So ist die App entstanden

Claude Code und Codex haben die App unabhängig voneinander nach derselben [Spezifikation](docs/SPEC.md) gebaut, ohne Eingriff. Die Entscheidungsregel stand vorher fest: zuerst verdeckte Abnahmetests, dann eine Blindbewertung.

| | Claude Code | Codex |
|---|---|---|
| Verdeckt geprüfte Anforderungen, erste Abgabe | 45 von 45 | 42 von 45 |
| Blindbewertung, höchstens 25 | 22 | 25 |

Der Abstand in den verdeckten Tests lag unter der festgelegten Schwelle von 10 Prozentpunkten, und alle drei Fehlschläge gingen auf zu enge Tests zurück. Deshalb entschied die Blindbewertung. Weitergeführt wird die Fassung von Codex. Ein Lauf je Werkzeug und eine bewertende Person ergeben einen Fallvergleich. Welches Modell allgemein besser ist, zeigt er nicht.

[Ergebnisse und Grenzen](docs/vergleich/ergebnisse.md) · [Protokoll](docs/vergleich/protokoll.md) · [Arbeitsablauf](docs/arbeitsablauf.md)

Lars Grahneis, Assistenzarzt Pathologie, Universitätsklinikum des Saarlandes (UKS), Homburg

Privates Projekt, kein Angebot des UKS.
