# Avatorium

[English version](README.md)

Avatorium macht aus einem Lehrthema ein geprüftes Skript, einen Szenenplan und ein Video mit dem eigenen Avatar bei HeyGen. Gedacht ist es für eine einzelne Lehrperson am eigenen Rechner. Die Videos können deutsch oder englisch sein.

An HeyGen geht erst etwas, wenn jede Fachaussage einen Beleg hat und von dir abgehakt ist.

![Szenen mit Zeitleiste: Jede Szene ist so breit, wie sie dauert](docs/bilder/szenen-dunkel.png)

| Prüfung (helles Thema) | Auf dem Telefon |
|---|---|
| ![Prüfung mit Aussagen, Quellen und offenen Punkten](docs/bilder/pruefung-hell.png) | <img src="docs/bilder/szenen-mobil.png" alt="Szenen bei 375 Pixel Breite" width="260"> |

## Ablauf

1. **Thema:** Titel, ein Lernziel, Zielgruppe, Zieldauer.
2. **Quellen:** selbst eingetragen oder von der KI vorgeschlagen, dann von dir geöffnet und bestätigt.
3. **Skript:** Abschnitte, dazu jede Fachaussage einzeln mit Beleg.
4. **Szenen:** Zeitleiste für YouTube (16:9, 4–8 Minuten) und LinkedIn (9:16, 60–90 Sekunden).
5. **Prüfung:** Der Server sperrt HeyGen, solange etwas offen ist. Änderst du eine Aussage oder den Sprechtext, verfällt die Bestätigung.
6. **Video:** Prompt kopieren oder einen Auftrag an Studio oder Video Agent senden, nachdem du Dauer und Preis gesehen hast.
7. **Lernlog:** eine Erkenntnis je Video.

## Schnellstart

Nötig ist Node.js 22 oder neuer. Unter Windows bitte WSL2 verwenden.

```bash
npm ci
npm run build
npm start
```

Danach <http://127.0.0.1:4317> öffnen. `npm run doctor` prüft die Einrichtung.

Alle Einstellungen sind freiwillig. Zum Ändern `.env.example` nach `.env` kopieren. Für KI-Aufgaben installierst du `claude` oder `codex` und meldest dich dort an, oder du nutzt die Zwischenablage mit einem beliebigen Chat. Für Videos direkt aus der App trägst du `HEYGEN_API_KEY` ein.

Anleitungen: [Avatar anlegen](docs/avatar-anlegen.md), [Das erste Video](docs/erstes-video.md).

## Grenzen

- Die HeyGen-Formate stammen aus der Dokumentation. Getestet wurde gegen eine Nachbildung, **nicht mit einem echten, bezahlten Render**.
- Das Sprechtempo (130 Wörter je Minute auf Deutsch, 150 auf Englisch) ist ein Startwert ohne Beleg. Trage echte Dauern im Lernlog ein.
- HeyGen Studio kennt keine Texteinblendungen. Die App gibt sie mit Zeitangabe aus, damit du sie von Hand ergänzen kannst.
- Der Video Agent kann den Wortlaut verändern. Nur Studio bekommt den Sprechtext Szene für Szene.
- Ob eine Quelle eine Aussage wirklich trägt, kann die App nicht beurteilen. Das bleibt deine Aufgabe.
- Es gibt keinen Upload zu YouTube oder LinkedIn, keinen Videoschnitt und keinen Mehrbenutzerbetrieb.

## Datenschutz

- Der Server lauscht nur auf `127.0.0.1`. Projekte liegen als JSON-Dateien in `./data`. Es gibt keine Nutzungsstatistik.
- KI-Aufgaben senden Thema, Notizen, Quellen und Skript an Anthropic oder OpenAI. Ein Render sendet Sprechtext und Bilder an HeyGen. **Trage nie Patientendaten ein.**
- Der HeyGen-Schlüssel bleibt im Server und wird aus Antworten und Protokollen entfernt.
- Histologische Bilder brauchen eine Quelle und die bestätigte Anonymisierung. KI-erzeugte Histologie ist gesperrt.

## Abo-Regeln

Avatorium startet die offiziellen Programme `claude` und `codex` mit deiner eigenen Anmeldung. Es bietet kein eigenes Login an, liest keine Zugangsdaten und entfernt API-Schlüssel aus der Umgebung dieser Programme, damit darüber nichts nach Verbrauch abgerechnet wird.

Die Anbieter können ändern, wie solche automatischen Aufrufe auf ein Abo angerechnet werden. Prüfe vor häufiger Nutzung den aktuellen Stand und teile deine Anmeldung nicht: [Claude: Agent SDK und `claude -p` im Abo](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan), [Claude Code: Rechtliches](https://code.claude.com/docs/en/legal-and-compliance), [Codex: Anmeldung](https://developers.openai.com/codex/auth). Das API-Guthaben bei HeyGen ist vom Website-Abo getrennt.

## Entwicklung

```bash
npm run typecheck && npm run lint && npm test
npm run build && npm run build:demo
npm run test:acceptance
```

`shared/` enthält die Regeln für Server, Oberfläche und Demo, `server/` die lokale API, `web/` die React-Oberfläche. `dist-demo/` ist eine statische Demo, die unter jedem Pfad läuft. Zum Veröffentlichen unter *Settings → Pages* als Quelle *GitHub Actions* wählen und den Workflow „Demo veröffentlichen“ starten. Die Spezifikation steht in [docs/SPEC.md](docs/SPEC.md).

## Angaben und Lizenz

Lars Grahneis, Assistenzarzt Pathologie, Universitätsklinikum des Saarlandes (UKS), Homburg

Privates Projekt, kein Angebot des UKS.

[MIT-Lizenz](LICENSE). Die mitgelieferten Schriften Archivo und Martian Mono stehen unter der SIL Open Font License, siehe [web/public/lizenzen.txt](web/public/lizenzen.txt).
