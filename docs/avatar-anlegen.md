# Avatar und Stimme bei HeyGen anlegen

Avatorium nutzt einen Avatar, den du selbst bei HeyGen anlegst: einen Digital Twin aus einer Videoaufnahme von dir. Das geschieht auf der HeyGen-Website, nicht in dieser App.

Stand: 28.12.2026, nach öffentlich auffindbaren HeyGen-Seiten und nicht selbst durchgeführt. HeyGen ändert Oberfläche und Vorgaben. Maßgeblich ist, was dort beim Anlegen steht.

## 1. Aufnahme vorbereiten

- Nimm nur dich selbst auf, in ruhiger Umgebung mit gleichmäßigem Licht und gutem Ton.
- Schau in die Kamera und sprich so, wie du später im Video sprechen willst.
- Achte auf den Hintergrund: keine Präparate, Bildschirme, Etiketten, Namensschilder oder anderen Personen.
- Kläre vorher mit deinem Arbeitgeber, ob du in Dienstkleidung oder Diensträumen aufnehmen darfst.

**Länge:** Die Angaben von HeyGen widersprechen sich. Die [Entwicklerdokumentation](https://developers.heygen.com/docs/avatar-consent) nennt rund zwei Minuten natürliches Sprechen, eine [neuere Anleitung zu Avatar V](https://community.heygen.com/public/resources/avatar-v-live-webinar-recap-top-questions-answered-2026-04-16) 15 Sekunden. Richte dich nach dem Hinweis beim Hochladen.

## 2. Digital Twin anlegen

1. Bei HeyGen anmelden und einen neuen Avatar als Digital Twin aus einem Video anlegen.
2. Die Aufnahme hochladen.
3. Die Einwilligung aufnehmen: Du liest den vorgegebenen Text wörtlich vor. HeyGen prüft damit, dass du die Person im Video bist ([Anleitung zur Einwilligung](https://help.heygen.com/en/articles/12092609-recording-your-consent-video)).
4. Warten, bis der Avatar fertig ist. Unfertige Avatare zeigt Avatorium nicht an.

## 3. Stimme

Beim Digital Twin entsteht laut HeyGen eine Stimme aus derselben Aufnahme. Du kannst auch eine eigene Stimme getrennt anlegen. Avatorium zeigt eigene Stimmen zuerst und kommt mit einfachen und professionellen Klonen zurecht.

Höre vor dem ersten Video Fachwörter, Abkürzungen und Zahlen probe. Klingt etwas falsch, schreibe es im Sprechtext aus.

## 4. Mit Avatorium verbinden

Ohne Schlüssel geht es auch: Du kopierst den Prompt aus dem Bereich **Video** und fügst ihn auf der HeyGen-Website ein.

Für Aufträge direkt aus der App:

1. In den HeyGen-Einstellungen einen API-Schlüssel erzeugen. Prüfe dabei, ob dein Tarif eigene Avatare über die API erlaubt.
2. Das API-Guthaben aufladen. Es ist vom Website-Abo getrennt.
3. `.env.example` nach `.env` kopieren und `HEYGEN_API_KEY` eintragen. Die Datei wird nicht eingecheckt.
4. Den Preis je Videominute aus deinem Konto als `HEYGEN_USD_PER_MINUTE` eintragen. Sonst zeigt die App „Preis unbekannt“.
5. Die App neu starten und `npm run doctor` ausführen.

Danach wählst du im Bereich **Video** Avatar und Stimme.

## Sicherheit

- Wer den Schlüssel hat, kann auf deine Kosten Videos mit deinem Gesicht erzeugen. Gib ihn nicht weiter. Bei Verdacht sofort bei HeyGen löschen und neu erzeugen.
- Kennzeichne jedes Video als KI-erzeugt. Den Text dafür liefert das Paket der App.
