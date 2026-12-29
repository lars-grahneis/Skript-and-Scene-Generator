# Eigenen Avatar und Stimme anlegen

Für den manuellen Skriptentwurf brauchst du kein HeyGen-Konto. Die folgenden Schritte betreffen die Videoproduktion. Bezeichnungen und Tarifgrenzen können sich ändern.

1. Prüfe bei HeyGen, welche Verarbeitung von Gesicht und Stimme dein Tarif vorsieht und wie du Aufnahmen wieder löschen kannst. Nutze nur deine eigene Identität. Wähle einen neutralen Raum ohne Klinikunterlagen, Namensschilder oder fremde Personen.
2. Öffne in der Avatarverwaltung die Erstellung eines eigenen Avatars und wähle **Digital Twin**. Folge den aktuellen Vorgaben für Aufnahmeformat, Länge und Einwilligung. Nimm dich bei ruhigem Licht mit Blick in die Kamera und gleichmäßiger, natürlicher Sprache auf.
3. Schließe die von HeyGen verlangte Identitäts- und Einwilligungsprüfung ab. Warte, bis ein eigener Look fertig verarbeitet ist. Ein Look ist die konkrete Darstellung, die später im Video erscheint.
4. Prüfe in der Stimmenverwaltung, ob deine Stimme bereits zugeordnet ist. Falls nötig, erstelle mit einer sauberen Sprachaufnahme einen eigenen Stimmklon. Bestätige deine Rechte und warte auf die Aktivierung. Prüfe die Aussprache medizinischer Begriffe anhand der verfügbaren Hörprobe.
5. Prüfe API-Zugriff und Guthaben getrennt vom Website-Abo. Hinterlege deinen API-Schlüssel ausschließlich in der lokalen Datei `.env` unter HEYGEN_API_KEY. Übernimm einen Minutenpreis nur, wenn du ihn für deinen Produktionsweg belegen kannst. Lass HEYGEN_BASE_URL unverändert.
6. Starte Avatorium neu. Öffne **Video → Avatare und Stimmen laden**. Wähle den fertigen Look und prüfe seine vorausgewählte Stimme. Eigene Stimmen stehen vor den öffentlichen Stimmen der Videosprache.

Fehlt der Look, prüfe Verarbeitungsstatus und Konto. Fehlt die Stimme, prüfe ihre Aktivierung. Der lokale Befehl `npm run doctor` prüft nur, ob ein Schlüssel hinterlegt ist. Er prüft weder dessen Gültigkeit noch das Guthaben.

[Weiter zum ersten Video](erstes-video.md)
