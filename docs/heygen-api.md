# HeyGen-API: geprüfter Wissensstand

Stand: 25.12.2026. Grundlage ist die offizielle Dokumentation unter `developers.heygen.com/docs`. Formate wurden dort gelesen, aber **nicht** mit einem echten Render ausprobiert. Was offen ist, steht im letzten Abschnitt.

## Zugang

- Basis: `https://api.heygen.com`
- Kopfzeile: `X-Api-Key: <Schlüssel>`
- Abrechnung: Ein API-Guthaben (Wallet), 1 Credit = 1 US-Dollar. Es ist vom Website-Abo getrennt.
- Ohne gültigen Schlüssel antwortet die API mit `401` und `error.code = "unauthorized"`.

## Genutzte Aufrufe

| Zweck | Aufruf |
|---|---|
| Eigene Avatar-Looks | `GET /v3/avatars/looks?ownership=private&limit=50` |
| Eigene Stimmen | `GET /v3/models/audio/voices?type=private&limit=100` |
| Öffentliche Stimmen | `GET /v3/models/audio/voices?type=public&language=de&limit=50` |
| Bild hochladen | `POST /v3/assets` (multipart, Feld `file`) |
| Video aus Szenen | `POST /v3/videos` mit `type: "studio"` |
| Status eines Videos | `GET /v3/videos/{video_id}` |
| Video per Prompt | `POST /v3/video-agents` |
| Status der Agent-Sitzung | `GET /v3/video-agents/{session_id}` |

Alle Antworten stecken in `data`. Listen liefern zusätzlich `has_more` und `next_token`; die nächste Seite wird mit `?token=<next_token>` geholt.

### Looks

Jeder Look hat unter anderem `id`, `name`, `avatar_type` (`studio_avatar`, `digital_twin`, `photo_avatar`), `preview_image_url`, `default_voice_id`, `supported_api_engines` und bei eigenen Avataren `status` (`processing`, `completed`, `failed`). Die `id` des Looks ist der Wert für `avatar_id`.

### Stimmen

Jede Stimme hat `voice_id`, `name`, `language`, `mode` (`instant` oder `professional`) und `status` (`ACTIVE`, `PENDING`, `FAILED`).

## Studio-Video

```json
{
  "type": "studio",
  "title": "Titel",
  "aspect_ratio": "16:9",
  "resolution": "1080p",
  "caption": { "file_format": "srt" },
  "scenes": [
    {
      "type": "avatar_video",
      "input": {
        "type": "avatar",
        "avatar_id": "look_…",
        "script": "Gesprochener Text",
        "voice_id": "voice_…",
        "voice_settings": {
          "engine_settings": { "engine_type": "heygen_voice", "model": "heygen-voice-1" }
        }
      }
    },
    {
      "type": "image",
      "source": { "type": "asset_id", "asset_id": "asset_…" },
      "script": "Gesprochener Text zum Bild",
      "voice_id": "voice_…",
      "voice_settings": {
        "engine_settings": { "engine_type": "heygen_voice", "model": "heygen-voice-1" }
      }
    },
    {
      "type": "image",
      "source": { "type": "asset_id", "asset_id": "asset_…" },
      "duration": 4
    }
  ]
}
```

Regeln aus der Dokumentation:

- 1 bis 50 Szenen je Video. Skripttext höchstens 5.000 Zeichen je Szene.
- `resolution` ist `720p` oder `1080p`.
- `aspect_ratio` ist unter anderem `16:9` oder `9:16`.
- Eine Bildszene hat **entweder** `script` mit `voice_id` **oder** `duration` (höchstens 300 Sekunden), nie beides.
- Bilder als öffentliche URL oder `asset_id`. Base64 wird mit `400` abgelehnt.
- `engine_settings` immer mitsenden. Fehlt die Angabe, wählt HeyGen die Sprach-Engine selbst, und das Video kann nach der Annahme noch scheitern.
- Eine Stimme mit `mode: "professional"` arbeitet nur mit `heygen_voice` und **ohne** `model`.
- Ein Untertitel als eigene Datei kommt über `subtitle_url`. `"caption": {"file_format": "srt", "style": "default"}` brennt die Untertitel zusätzlich ein.
- **Studio-Szenen kennen keine Texteinblendungen.** Text im Bild muss Teil der Bilddatei sein oder nach dem Rendern ergänzt werden.

Antwort: `{"data": {"video_id": "…", "status": "…"}}`

### Idempotency-Key

`POST /v3/videos` und `POST /v3/video-agents` nehmen die Kopfzeile `Idempotency-Key` an (1–255 Zeichen aus `[A-Za-z0-9_:.-]`, eine UUID passt). Innerhalb von 24 Stunden liefert derselbe Schlüssel die ursprüngliche Antwort, **auch wenn der Inhalt inzwischen anders ist**. Läuft die erste Anfrage noch, kommt `409` mit `request_in_progress`.

## Status

`GET /v3/videos/{video_id}` liefert `status`: `pending` → `processing` → `completed` oder `failed`.

- Fertig: `video_url`, `subtitle_url`, `thumbnail_url`, `duration` (Sekunden), `video_page_url`. Mit eingebrannten Untertiteln gibt es zusätzlich `captioned_video_url`; `video_url` bleibt dann ohne Untertitel.
- Fehlgeschlagen: `failure_code`, `failure_message`.
- Die Links laufen ab. Dateien herunterladen, nicht die Links speichern.

## Video Agent

```json
{
  "prompt": "1 bis 10.000 Zeichen",
  "mode": "generate",
  "avatar_id": "look_…",
  "voice_id": "voice_…",
  "orientation": "landscape"
}
```

`orientation` ist `landscape` oder `portrait`. Die Antwort enthält `session_id`, `status` und `video_id` (anfangs `null`). Danach die Sitzung abfragen, bis `video_id` gesetzt ist, dann das Video wie oben. Bei `failed` oder `waiting_for_input` nicht weiter warten.

Der Agent gestaltet frei. Eine Zusage, dass der Sprechtext wörtlich übernommen wird, steht nicht in der gelesenen Dokumentation.

## Fehler

```json
{ "error": { "code": "…", "message": "…", "param": null, "doc_url": "…", "request_id": "…" } }
```

| Status | Bedeutung |
|---|---|
| 400 | Ungültige Angaben |
| 401 | Schlüssel fehlt oder ist ungültig |
| 402 | Guthaben reicht nicht |
| 403 | Schlüssel darf diesen Aufruf nicht |
| 409 | Ressource noch nicht bereit oder Anfrage läuft schon |
| 429 | Zu viele Anfragen, `Retry-After` beachten |
| 500 | Fehler bei HeyGen |

Grenzen: Statusabfragen 500 je Minute, Uploads 30 je Minute. Empfohlener Abstand der Statusabfragen: 10 bis 30 Sekunden. Bilder bis 32 MB (PNG, JPEG).

## Offen

- **Preis je Minute:** Die Preisseite war nicht lesbar. `POST /v3/pricing/estimate` unterstützt `POST /v3/videos` und Video Agent laut Dokumentation noch nicht. Ein Preis darf deshalb nicht erfunden werden; er wird als Einstellung eingetragen.
- **Echter Render:** nicht ausprobiert.
