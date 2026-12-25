# Avatorium: Spezifikation

Avatorium macht aus einem Lehrthema ein geprüftes Skript, einen Szenenplan und ein Video mit dem eigenen Avatar bei HeyGen. Zielgruppe der Videos sind vor allem Medizinstudierende. Nutzer der App ist eine einzelne Lehrperson am eigenen Rechner.

Dieses Dokument legt fest, **was** die App können muss, und die Schnittstellen nach außen. Innerer Aufbau, Bibliotheken und Gestaltung im Detail sind frei. Jede Anforderung hat eine Nummer. HeyGen-Formate stehen in [`heygen-api.md`](heygen-api.md).

## 1. Rahmen

- **R-01 Technik.** TypeScript, React im Frontend, ein kleiner lokaler Node-Server (Node 22 oder neuer), Projekte als JSON-Dateien. Keine Datenbank, kein Cloud-Dienst.
- **R-02 Befehle.** Im Wurzelverzeichnis funktionieren nach `npm ci`:

  | Befehl | Wirkung |
  |---|---|
  | `npm run build` | baut Server und Oberfläche |
  | `npm start` | startet die gebaute App samt API auf einem Port |
  | `npm run build:demo` | erzeugt die statische Demo in `dist-demo/` |
  | `npm test` | eigene automatische Tests |
  | `npm run typecheck`, `npm run lint` | Prüfungen ohne Fehler |
  | `npm run doctor` | prüft Node-Version, `claude`, `codex`, HeyGen-Schlüssel (nur vorhanden oder nicht) und Datenordner; verständliche Ausgabe auf Deutsch |

- **R-03 Einstellungen.** Aus der Umgebung oder einer Datei `.env` im Arbeitsverzeichnis; die Umgebung hat Vorrang. `.env.example` ist vorhanden, `.env` und der Datenordner sind in `.gitignore`.

  | Variable | Standard | Bedeutung |
  |---|---|---|
  | `AVATORIUM_PORT` | `4317` | Port |
  | `AVATORIUM_DATA_DIR` | `./data` | Projekte und Medien |
  | `AVATORIUM_CLAUDE_BIN` | `claude` | Pfad zum Programm |
  | `AVATORIUM_CODEX_BIN` | `codex` | Pfad zum Programm |
  | `AVATORIUM_KI_TIMEOUT_MS` | `600000` | Abbruch eines KI-Aufrufs |
  | `HEYGEN_API_KEY` | leer | HeyGen-Schlüssel |
  | `HEYGEN_BASE_URL` | `https://api.heygen.com` | nur für Tests zu ändern |
  | `HEYGEN_USD_PER_MINUTE` | leer | Preis je Videominute für die Schätzung |

- **R-04 Unabhängig vom Repo-Namen.** Kein Pfad, kein Link und kein Workflow setzt den Namen des Repositorys voraus.

## 2. Datenmodell

**R-05** Ein Projekt hat genau diese Form. Unbekannte Felder werden beim Speichern abgelehnt oder entfernt, aber nie ausgeführt oder angezeigt.

```ts
type Projekt = {
  schemaVersion: 1;
  id: string;                 // vom Server vergeben, nur [a-z0-9-]
  revision: number;           // beginnt bei 1, steigt mit jeder Änderung um mindestens 1
  erstelltAm: string;         // ISO 8601
  aktualisiertAm: string;
  thema: {
    titel: string;            // Pflicht, 1–200 Zeichen
    zielgruppe: string;
    lernziel: string;         // genau ein Lernziel
    sprache: "de" | "en";     // Sprache des Videos
    notizen: string;
    zielminuten: number;      // 4–8, Standard 6
  };
  quellen: Quelle[];
  skript: { abschnitte: Abschnitt[] };
  aussagen: Aussage[];
  fassungen: {
    youtube:  { szenen: Szene[] };   // 16:9, 4–8 Minuten
    linkedin: { szenen: Szene[] };   // 9:16, 60–90 Sekunden
  };
  pruefung: { keinPatientenbezug: boolean; wortlautGelesen: boolean };
  heygen: { avatarId: string; stimmeId: string };
  renders: Render[];
  lernlog: LernlogEintrag[];
};

type Quelle = {
  id: string; titel: string;
  art: "leitlinie" | "artikel" | "buch" | "web" | "sonstige";
  registernummer: string;     // z. B. AWMF-Registernummer oder DOI, sonst ""
  stand: string;              // z. B. "2025-06", sonst ""
  url: string;                // leer oder http(s)
  geprueft: boolean;          // von der Lehrperson geöffnet und bestätigt
};

type Abschnitt = {
  id: string;
  typ: "lernziel" | "einstieg" | "kernkonzept" | "klinikbezug" | "fehler" | "abruffrage" | "fazit";
  text: string;
};

type Aussage = { id: string; text: string; quellenIds: string[]; geprueft: boolean };

type Szene = {
  id: string;
  art: "avatar" | "bild";
  sprechtext: string;
  regie: string;              // Hinweis zu Haltung, Ton, Blick
  bildidee: string;
  einblendung: string;        // kurzer Text im Bild
  standdauer: number;         // Sekunden, 1–300; zählt nur bei Bildszenen ohne Sprechtext
  bild: Bild | null;
};

type Bild = {
  datei: string;              // vom Server vergebener Dateiname
  herkunft: "schema" | "histologie" | "foto" | "sonstige";
  kiErzeugt: boolean;
  quelle: string;
  anonymisiert: boolean;
  rechteGeklaert: boolean;
};

type Render = {
  id: string;
  format: "youtube" | "linkedin";
  weg: "studio" | "agent";
  status: "gesendet" | "laeuft" | "fertig" | "fehlgeschlagen" | "unklar";
  idempotencyKey: string;
  sessionId: string | null;
  videoId: string | null;
  gestartetAm: string;
  dauerGeschaetzt: number;    // Sekunden
  dauerEcht: number | null;
  kostenGeschaetztUsd: number | null;
  fehler: string | null;
  dateien: { video: string | null; untertitel: string | null };
};

type LernlogEintrag = {
  id: string; datum: string; format: "youtube" | "linkedin";
  kostenUsd: number | null; dauerGeschaetzt: number | null; dauerEcht: number | null;
  zuschauerbindungProzent: number | null;   // 0–100
  erkenntnis: string;                       // Pflicht: eine Erkenntnis
};
```

- **R-06 Dauer.** Dauer einer Szene in Sekunden = Zahl der Wörter im Sprechtext ÷ Sprechtempo × 60, kaufmännisch auf ganze Sekunden gerundet, mindestens 2. Sprechtempo: Deutsch 130, Englisch 150 Wörter je Minute. Wörter sind durch Leerraum getrennt. Bildszenen ohne Sprechtext dauern `standdauer`. Avatarszenen ohne Sprechtext dauern 0. Das Tempo ist ein Startwert ohne Beleg, und die App sagt das.
- **R-07 Demo-Projekt.** `demo/projekt.json` entspricht diesem Modell und wird unverändert verwendet. Die zugehörigen Bilder liegen in `demo/medien/`.

## 3. HTTP-Schnittstelle

Alle Pfade beginnen mit `/api`. Anfragen und Antworten sind JSON, außer wo anders genannt. Fehler haben immer die Form `{ "fehler": { "code": "…", "nachricht": "…" } }` mit einer verständlichen deutschen Nachricht.

| Nr. | Aufruf | Verhalten |
|---|---|---|
| **R-10** | `GET /api/health` | `200 { "ok": true, "name": "avatorium" }` |
| **R-11** | `GET /api/status` | `{ claude: { verfuegbar, version }, codex: { verfuegbar, version }, heygen: { schluesselVorhanden } }`. Der Schlüssel selbst erscheint in keiner Antwort und keinem Protokoll. |
| **R-12** | `GET /api/projekte` | `[{ id, titel, aktualisiertAm }]`, neueste zuerst |
| **R-13** | `POST /api/projekte` mit `{ thema }` | `201` mit vollständigem Projekt; fehlende Themenfelder erhalten Standardwerte, leerer Titel ergibt `400 ungueltig` |
| **R-14** | `GET /api/projekte/:id` | Projekt oder `404 nicht_gefunden` |
| **R-15** | `PUT /api/projekte/:id` mit Projekt | speichert und liefert den neuen Stand. Ungültige Form: `400 ungueltig`. Veraltete `revision`: `409 veraltet`, nichts wird überschrieben. `id`, `erstelltAm` und `renders` kann der Aufrufer nicht ändern. |
| **R-16** | `DELETE /api/projekte/:id` | `204`; auch die Medien des Projekts werden gelöscht |
| **R-17** | `POST /api/projekte/:id/ki` mit `{ motor, aufgabe, format?, szeneId? }` | führt eine KI-Aufgabe aus und liefert das geänderte Projekt (Abschnitt 4) |
| **R-18** | `GET /api/projekte/:id/ki/prompt?aufgabe=…` | `{ prompt, schema }` für die Zwischenablage |
| **R-19** | `POST /api/projekte/:id/ki/einfuegen` mit `{ aufgabe, antwort, format?, szeneId? }` | übernimmt eine eingefügte Antwort; versteht reines JSON und JSON in einem Markdown-Codeblock, auch mit Text davor und danach. Unbrauchbares ergibt `422 ki_antwort_ungueltig`, das Projekt bleibt unverändert. |
| **R-20** | `GET /api/projekte/:id/pruefung?format=…` | `{ freigegeben, offen: [{ code, text, bezug }] }` (Abschnitt 5) |
| **R-21** | `POST /api/projekte/:id/bilder?szeneId=…&format=…` | Rohdaten mit `Content-Type: image/png` oder `image/jpeg`, höchstens 32 MB; prüft den Dateiinhalt, nicht nur die Kopfzeile. Falscher Typ `415`, zu groß `413`. Liefert das Projekt; die Szene hat danach ein `bild` mit `herkunft: "sonstige"` und allen Bestätigungen auf `false`. |
| **R-22** | `GET /api/projekte/:id/medien/:datei` | liefert Bild, Video oder Untertitel des Projekts |

`format` ist überall `youtube` (Standard) oder `linkedin`.

**R-23 Haltbarkeit.** Ein Projekt übersteht einen Neustart. Geschrieben wird in eine temporäre Datei, die danach umbenannt wird, damit ein Abbruch keine halbe Datei hinterlässt. Eine beschädigte Projektdatei verhindert weder den Start noch die Anzeige der übrigen Projekte.

## 4. KI über die eigenen Abos

Die App ruft die offiziellen Programme `claude` und `codex` auf, bei denen die Lehrperson selbst angemeldet ist. Sie bietet kein eigenes Login an und liest keine Zugangsdaten.

- **R-30 Aufruf Claude.** `claude -p --output-format json --json-schema <Schema>` mit ausschließlich der Websuche als verfügbarem Werkzeug (`--tools WebSearch --allowedTools WebSearch`). Kein `--bare`, weil dieser Modus das Abo-Login nicht nutzt. Das Ergebnis steht in `structured_output`; `is_error: true` ist ein Fehler.
- **R-31 Aufruf Codex.** `codex exec --sandbox read-only --skip-git-repo-check --output-schema <Datei> -o <Datei> -`; bei der Aufgabe `quellen` zusätzlich `--web-search live`. Das Ergebnis steht in der Ausgabedatei. Das Schema hat in jedem Objekt `additionalProperties: false` und führt alle Felder in `required`, sonst lehnt der Dienst es ab.
- **R-32 Sicherer Start.** Kein Aufruf über eine Shell. Der Prompt geht über die Standardeingabe, nicht über die Kommandozeile. Arbeitsverzeichnis ist ein leerer temporärer Ordner, der danach gelöscht wird. Aus der Umgebung des Unterprogramms werden `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `OPENAI_API_KEY`, `CODEX_API_KEY` und `HEYGEN_API_KEY` entfernt, damit nichts nach Verbrauch abgerechnet wird.
- **R-33 Fehlerfälle.** Programm fehlt: `503 motor_fehlt`. Zeitüberschreitung: `504 ki_timeout`, das Unterprogramm wird beendet. Fehler oder Abbruch des Programms: `502 ki_fehler`. Antwort passt nicht zum Schema: `422 ki_antwort_ungueltig`. In allen Fällen bleibt das Projekt unverändert.
- **R-34 Aufgaben und Antwortformate.**

  | `aufgabe` | Antwort der KI | Wirkung |
  |---|---|---|
  | `quellen` | `{ quellen: [{ titel, art, registernummer, stand, url }] }` | wird an die Quellenliste **angehängt**; gleiche URL nicht doppelt |
  | `skript` | `{ abschnitte: [{ typ, text }], aussagen: [{ text, quellenIds }] }` | ersetzt Skript und Aussagen |
  | `szenen` | `{ szenen: [{ art, sprechtext, regie, bildidee, einblendung, standdauer }] }` | ersetzt die YouTube-Fassung |
  | `kurzfassung` | wie `szenen` | ersetzt die LinkedIn-Fassung, Grundlage ist die YouTube-Fassung |
  | `szene` | `{ szene: { … } }` | ersetzt genau die Szene `szeneId` in `format`; ID und vorhandenes Bild bleiben |

- **R-35 Kein Vertrauensvorschuss.** Von der KI kommende Quellen und Aussagen sind immer `geprueft: false`, auch wenn die Antwort etwas anderes behauptet. IDs vergibt der Server. Verweise auf unbekannte Quellen werden entfernt.
- **R-36 Inhalt der Prompts.** Die Prompts enthalten Zielgruppe, Lernziel, Sprache, Zieldauer, Notizen und die vorhandenen Quellen mit ID. Sie verlangen:
  - Klinik, Diagnostik und Therapie vor Morphologie, sofern das Thema es hergibt
  - genau ein Lernziel am Anfang, mindestens eine Abruffrage, Fazit am Ende
  - jede prüfbare Fachaussage einzeln in `aussagen` mit Quelle, nichts erfinden, Fehlendes benennen
  - Leitlinien mit Titel, Registernummer und Stand; bei fehlender deutscher Leitlinie den internationalen Standard kennzeichnen
  - keine Patientendaten, keine KI-erzeugten histologischen Bilder als Bildidee

## 5. Fachliche Prüfung vor HeyGen

- **R-40 Sperre.** Solange `pruefung` für ein Format offene Punkte hat, antworten HeyGen-Prompt, Vorschau und Render mit `409 pruefung_offen`. Die Sperre sitzt im Server, nicht nur in der Oberfläche.
- **R-41 Offene Punkte.**

  | `code` | Bedingung | `bezug` |
  |---|---|---|
  | `keine_szenen` | Fassung hat keine Szene | `null` |
  | `aussage_ohne_beleg` | Aussage hat keine vorhandene Quelle | Aussage-ID |
  | `aussage_ungeprueft` | Aussage nicht abgehakt | Aussage-ID |
  | `patientenbezug_offen` | `keinPatientenbezug` ist nicht bestätigt | `null` |
  | `wortlaut_offen` | `wortlautGelesen` ist nicht bestätigt | `null` |
  | `ki_histologie` | Bild ist `histologie` und `kiErzeugt` | Szenen-ID |
  | `histologie_nachweis` | Bild ist `histologie`, aber Quelle leer oder nicht `anonymisiert` | Szenen-ID |
  | `bildrechte_offen` | Bild ohne `rechteGeklaert` | Szenen-ID |
  | `bild_fehlt` | Bildszene ohne `bild` | Szenen-ID |

- **R-42 Bestätigungen verfallen.** Der Server setzt beim Speichern zurück:
  - `geprueft` einer Aussage, wenn sich ihr Text oder ihre Quellen gegenüber dem gespeicherten Stand geändert haben oder wenn sie neu ist
  - `geprueft` einer Quelle, wenn sich Titel, Registernummer, Stand oder URL geändert haben
  - `wortlautGelesen`, wenn sich in einer der beiden Fassungen Sprechtext, Einblendung, Reihenfolge oder Zahl der Szenen geändert hat, auch durch die KI

  Wer nach der Änderung erneut bestätigt, speichert ein zweites Mal.
- **R-43 KI-Histologie.** Für ein als `histologie` und `kiErzeugt` markiertes Bild gibt es keine Möglichkeit, die Sperre zu umgehen, außer das Bild zu entfernen oder zu ersetzen.

## 6. HeyGen

- **R-50 Prompt zum Kopieren.** `GET /api/projekte/:id/heygen/prompt?format=…` liefert `{ prompt }` mit höchstens 10.000 Zeichen: Format, Zieldauer, Sprache und je Szene Sprechtext wörtlich, Regie, Bildidee und Einblendung, dazu die Anweisung, den Sprechtext nicht zu verändern. Passt der Sprechtext nicht hinein, kommt `422 heygen_limit` statt einer Kürzung.
- **R-51 Avatare und Stimmen.** `GET /api/heygen/avatare` liefert `[{ id, name, art, vorschaubild, standardstimme }]` der eigenen, fertigen Looks. `GET /api/heygen/stimmen` liefert `[{ id, name, sprache, modus, eigene }]`, eigene zuerst, dann öffentliche in der Sprache `?sprache=de|en`. Alle Seiten der Listen werden gelesen. Ohne Schlüssel: `503 heygen_schluessel_fehlt`.
- **R-52 Vorschau.** `POST /api/projekte/:id/heygen/vorschau` mit `{ format, weg }` liefert `{ anfrage, sekunden, kostenUsd, bestaetigung }`. `anfrage` ist der Inhalt, der an HeyGen geht; noch nicht hochgeladene Bilder stehen darin mit `asset_id: "lokal:<datei>"`. Es wird nichts gesendet, was Kosten auslöst. Fehlt Avatar oder Stimme im Projekt: `422 avatar_fehlt`. Fehlt der Schlüssel: `503 heygen_schluessel_fehlt`. `kostenUsd` ist Minuten × `HEYGEN_USD_PER_MINUTE`, ohne diesen Wert `null`; dann sagt die Oberfläche „Preis unbekannt“.
- **R-53 Bestätigung.** `POST /api/projekte/:id/heygen/render` mit `{ format, weg, bestaetigung }` antwortet `202` mit dem neuen Render. Die Bestätigung stammt aus der Vorschau, gilt genau einmal und nur, solange sich `anfrage` nicht geändert hat. Sonst: `409 bestaetigung_ungueltig`, und an HeyGen geht nichts.
- **R-54 Weg `studio`.** Baut `POST /v3/videos` nach `heygen-api.md`: YouTube `16:9`, LinkedIn `9:16`, `1080p`, Untertitel als SRT, bei LinkedIn zusätzlich eingebrannt. Avatarszenen werden `avatar_video`, Bildszenen `image`, jeweils in der Reihenfolge der Fassung. Avatarszenen ohne Sprechtext werden abgelehnt (`422 heygen_limit`), ebenso mehr als 50 Szenen oder mehr als 5.000 Zeichen je Szene. Der Sprechtext wird zeichengenau übergeben. Bilder werden vor dem Render über `POST /v3/assets` hochgeladen.
- **R-55 Weg `agent`.** Sendet den Prompt aus R-50 an `POST /v3/video-agents` mit Avatar, Stimme und Ausrichtung. Die Oberfläche warnt vorher, dass der Wortlaut nicht garantiert ist.
- **R-56 Kein doppelter Render.** Vor dem Senden wird der Render mit `idempotencyKey` gespeichert, und der Schlüssel geht als Kopfzeile mit. Kostenpflichtige Aufrufe werden nie automatisch wiederholt. Bleibt die Antwort aus oder bricht die Verbindung ab, ist der Status `unklar`. `POST /api/projekte/:id/renders/:renderId/wiederholen` sendet **dieselbe** Anfrage mit **demselben** Schlüssel erneut und ist nur bei `unklar` erlaubt, sonst `409 nicht_erlaubt`.
- **R-57 Status.** `POST /api/projekte/:id/renders/:renderId/aktualisieren` fragt HeyGen einmal ab und liefert den Render. Bei `completed` werden Video und Untertitel in den Datenordner geladen, `dauerEcht` gesetzt und der Status `fertig`. Bei LinkedIn wird das Video mit eingebrannten Untertiteln gespeichert, wenn HeyGen eines liefert. Bei `failed` steht der Grund in `fehler`. Die Oberfläche fragt höchstens alle 10 Sekunden ab und hört bei einem Endstatus auf.
- **R-58 Fehler von HeyGen.** Lehnt HeyGen ab, ist der Render `fehlgeschlagen` mit verständlicher Nachricht: 401 Schlüssel ungültig, 402 Guthaben reicht nicht, 429 zu viele Anfragen, sonst die Nachricht von HeyGen. Der Schlüssel erscheint darin nie.

## 7. Paket für die Veröffentlichung

- **R-60 Texte.** `GET /api/projekte/:id/paket?format=…` liefert `{ titel, beschreibung, kapitel, linkedinText, kiHinweis, einblendungen, quellen }`.
  - `beschreibung` enthält Lernziel, bei YouTube die Kapitelmarken, alle Quellen mit Registernummer, Stand und Link und den KI-Hinweis.
  - `kapitel`: `[{ zeit: "00:00", titel }]`. Die erste Marke ist `00:00`, die Zeiten folgen aus R-06 und steigen an.
  - `einblendungen`: `[{ zeit, text }]`, weil HeyGen Studio keine Texteinblendungen kennt und sie von Hand ergänzt werden.
  - `kiHinweis` sagt in der Videosprache, dass Avatar und Stimme KI-erzeugt sind und eine reale Person nachbilden und dass der Inhalt fachlich geprüft wurde. Grundlage: Art. 50 Abs. 4 der Verordnung (EU) 2024/1689.
- **R-61 Download.** `GET /api/projekte/:id/paket.zip?format=…` liefert eine ZIP-Datei mit `titel.txt`, `beschreibung.txt`, `linkedin.txt`, `quellen.md`, `einblendungen.txt` und, falls vorhanden, `video.mp4` und `untertitel.srt` des neuesten fertigen Renders dieses Formats.
- Auch das Paket ist gesperrt, solange die Prüfung offen ist (`409 pruefung_offen`). Hochgeladen wird von Hand; die App erinnert an die YouTube-Einstellung für veränderte oder synthetische Inhalte.

## 8. Sicherheit

- **R-70 Nur lokal.** Der Server lauscht ausschließlich auf `127.0.0.1`. Anfragen mit einem anderen `Host` als `127.0.0.1:<Port>` oder `localhost:<Port>` erhalten `403`.
- **R-71 Fremde Webseiten.** Ändernde Anfragen mit fremdem `Origin` erhalten `403`. Ändernde Anfragen mit Inhalt, der weder `application/json` noch ein erlaubter Bildtyp ist, erhalten `415`. Es gibt keine CORS-Freigabe.
- **R-72 Pfade.** IDs und Dateinamen aus Anfragen können den Datenordner nicht verlassen.
- **R-73 Anzeige.** Inhalte aus KI, Quellen und Dateien werden als Text angezeigt, nie als HTML. Links entstehen nur aus `http`- und `https`-Adressen. Es gibt eine Content-Security-Policy ohne `unsafe-inline` für Skripte.
- **R-74 Geheimnisse.** Kein Schlüssel in Repository, Frontend-Build, Demo, Antworten oder Protokollen.

## 9. Oberfläche

- **R-80 Ablauf.** Startseite mit Projektliste; im Projekt sieben Bereiche: Thema, Quellen, Skript, Szenen, Prüfung, Video, Lernlog. Adresse: `#/projekt/<id>/<bereich>` mit `thema`, `quellen`, `skript`, `szenen`, `pruefung`, `video`, `lernlog`. Neuladen bleibt an derselben Stelle.
- **R-81 Speichern.** Änderungen werden ohne Knopfdruck gespeichert. Der Status ist sichtbar. Bei einem Konflikt oder Fehler geht keine Eingabe verloren, und die Meldung nennt den nächsten Schritt.
- **R-82 Szenen.** Zeitleiste mit Breite im Verhältnis zur Dauer, umschaltbar zwischen YouTube und LinkedIn. Szenen lassen sich bearbeiten, hinzufügen, löschen, nach vorn und hinten schieben (auch per Tastatur), teilen und einzeln neu erzeugen. Teilen trennt den Sprechtext an der Satzgrenze, die der Mitte am nächsten liegt; ohne Satzgrenze am nächsten Leerraum. Kein Wort geht verloren. Liegt die Gesamtdauer außerhalb von 4–8 Minuten oder 60–90 Sekunden, erscheint ein Hinweis, der nicht sperrt.
- **R-83 Prüfung.** Jede Aussage wird einzeln abgehakt, mit ihren Quellen als Link daneben. Es gibt keinen Knopf „Alle bestätigen“. Offene Punkte führen zur betroffenen Stelle.
- **R-84 Video.** Alle drei Wege aus Abschnitt 6, Kosten und Dauer vor der Bestätigung, Verlauf der Renders. Der Bestätigungsknopf nennt den Preis oder „Preis unbekannt“.
- **R-85 KI-Auswahl.** Wahl zwischen Claude, ChatGPT (Codex) und Zwischenablage. Ist ein Programm nicht verfügbar, wird das gesagt und die Zwischenablage angeboten. Während eines Aufrufs ist erkennbar, dass gearbeitet wird, und ein zweiter Start ist nicht möglich.
- **R-86 Lernlog.** Einträge anlegen, ansehen, löschen. Geschätzte und echte Dauer werden aus dem letzten fertigen Render vorgeschlagen.
- **R-87 Sprache.** Oberfläche auf Deutsch mit klaren, kurzen Texten.
- **R-88 Gestaltung „Schnittplatz“.** Dunkles Grundthema wie ein Schnittprogramm, die Zeitleiste ist das prägende Element. Akzente aus der HE-Färbung: Eosin-Rosa und Hämatoxylin-Violett. Helles Thema umschaltbar, die Wahl bleibt gespeichert. Eigenständig, kein Baukasten-Aussehen.
- **R-89 Zugänglichkeit.** WCAG 2.2 AA: Kontrast, sichtbarer Fokus, vollständige Bedienung per Tastatur, Beschriftungen, `prefers-reduced-motion`. Bei 375 Pixel Breite lesbar und ohne seitliches Scrollen der Seite; die Zeitleiste darf in sich scrollen.

### Kennungen für Bedienelemente

**R-90** Diese `data-testid` sind vorhanden:

| Bereich | Kennungen |
|---|---|
| Überall | `design-umschalter` (setzt `data-theme="dark"` oder `"light"` am `html`-Element), `speicherstatus` mit `data-status="gespeichert"`, `"speichert"` oder `"fehler"`, `fehlermeldung` |
| Start | `projekt-neu-titel` (Eingabe), `projekt-neu` (Knopf, legt an und öffnet Thema), `projekt-karte` |
| Navigation | `schritt-thema`, `schritt-quellen`, `schritt-skript`, `schritt-szenen`, `schritt-pruefung`, `schritt-video`, `schritt-lernlog` |
| Thema | `feld-titel`, `feld-zielgruppe`, `feld-lernziel`, `feld-sprache`, `feld-notizen`, `feld-zielminuten` |
| KI (Quellen, Skript, Szenen) | `ki-motor` (Auswahlfeld mit den Werten `claude`, `codex`, `zwischenablage`), `ki-start`, `ki-prompt`, `ki-antwort`, `ki-einfuegen` |
| Quellen | `quelle`, `quelle-hinzufuegen`, `quelle-link` |
| Skript | `abschnitt` mit `data-typ`, `aussage`, `ohne-beleg` |
| Szenen | `format-youtube`, `format-linkedin`, `zeitleiste`, `szene` mit `data-szene-id`, darin `szene-sprechtext`, `szene-dauer`, `szene-hoch`, `szene-runter`, `szene-teilen`, `szene-loeschen`; dazu `szene-hinzufuegen`, `gesamtdauer` |
| Prüfung | `aussage-pruefen` (Kontrollkästchen je Aussage), `kein-patientenbezug`, `wortlaut-gelesen`, `offener-punkt` mit `data-code`, `freigabe-status` mit `data-freigegeben="true"` oder `"false"` |
| Video | `heygen-prompt`, `prompt-kopieren`, `weg-studio`, `weg-agent`, `vorschau-laden`, `kosten`, `render-bestaetigen`, `render` mit `data-status`, `paket-laden` |
| Lernlog | `lernlog-erkenntnis`, `lernlog-speichern`, `lernlog-eintrag` |
| Demo | `demo-hinweis` |

`szene` bezeichnet die bearbeitbare Karte, nicht den Balken in der Zeitleiste. In Prüfung und Video gilt das zuletzt in Szenen gewählte Format, dort ebenfalls umschaltbar mit `format-youtube` und `format-linkedin`.

## 10. Öffentliche Demo

- **R-91** `dist-demo/` ist rein statisch, läuft unter jedem Unterpfad und zeigt das Projekt aus `demo/projekt.json` in allen sieben Bereichen. Bearbeiten ist möglich und bleibt im Speicher des Browsertabs.
- **R-92** Die Demo sendet keine Anfragen an `/api`, HeyGen oder andere Server. Schriften und Bilder liegen bei.
- **R-93** Ein sichtbarer Hinweis (`demo-hinweis`) erklärt, dass es eine Demo ist. KI- und HeyGen-Aufrufe sind deaktiviert und sagen, dass sie die lokale Version brauchen. Die Prüfregeln aus Abschnitt 5 gelten auch hier und reagieren auf Änderungen.

## 11. Auslieferung

- **R-95 README.** `README.md` auf Englisch, `README.de.md` auf Deutsch, gegenseitig verlinkt: Zweck, Screenshots, Schnellstart, Grenzen, Datenschutz, Abo-Regeln. Screenshots liegen im Repository und zeigen die echte App.
- **R-96 Anleitungen.** `docs/avatar-anlegen.md` (Digital Twin und Stimme bei HeyGen anlegen) und `docs/erstes-video.md` (vom Thema zum veröffentlichten Video), beide auf Deutsch.
- **R-97 GitHub Actions.** Ein Workflow prüft Typen, Lint, Tests und Builds. Ein zweiter veröffentlicht `dist-demo/` auf GitHub Pages, nur vom Standardbranch und von Hand startbar. Beide mit den geringsten nötigen Rechten.
- **R-98 Lizenz und Angaben.** MIT-Lizenz. Credit in README und App: „Lars Grahneis, Assistenzarzt Pathologie, Universitätsklinikum des Saarlandes (UKS), Homburg“, ohne E-Mail-Adresse. Dazu der Satz: „Privates Projekt, kein Angebot des UKS.“

## Nicht Teil dieser Version

Automatischer Upload zu YouTube oder LinkedIn, mehrere Nutzer, Hosting mit Login, Videoschnitt, englische Oberfläche.
