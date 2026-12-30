# Verdeckte Tests: Liste zur Freigabe

66 Tests zu 45 Anforderungen. Keine der beiden Bausitzungen bekommt diese Liste zu sehen. Eine Anforderung zählt als erfüllt, wenn alle ihre Tests bestehen. Zugeordnet wird nach der ersten Nummer.

**Worauf du achten solltest:** Prüft ein Test etwas, das dir egal ist? Fehlt etwas, das dir im Alltag wichtig wäre? Mehr musst du nicht beurteilen.

Startstand: `7e9f334a47e9a9327aca404d4037bcc6628dd5f9`  
Prüfsumme der Tests (SHA-256): `648ee7ca77b7f78c4d66cacccbb7971d4762982fab81a00429544b5b2f5d4119`. Nach deiner Freigabe wird nichts mehr geändert.

| Nr. | Geprüft wird |
|---|---|
| R-03 | Einstellungen aus .env, Umgebung hat Vorrang |
| R-04 | Kein fester Repo-Name in Code und Workflows |
| R-05 | Unbekannte Felder werden nicht gespeichert |
| R-06 | Dauer: Rundung, Mindestdauer, Bildszene, Englisch |
| R-13 | Leerer Titel wird abgelehnt |
| R-15 | Ungültige Form wird abgelehnt, nichts geändert |
| R-15 | Renders und Anlagedatum sind nicht von außen änderbar |
| R-16 | Löschen entfernt auch Medien |
| R-19 | Unbrauchbare Antwort ändert nichts |
| R-21 | Bildprüfung nach Inhalt, Typ und Größe |
| R-23 | Beschädigte Datei stört andere Projekte nicht |
| R-30 | Claude nur mit Websuche |
| R-31 | Codex: striktes Schema, Websuche nur bei Quellen |
| R-32 | Umgebung, Eingabe und Arbeitsordner sind abgeschottet |
| R-33 | Absturz, gemeldeter Fehler und falsches Format |
| R-33 | Zeitüberschreitung beendet das Unterprogramm |
| R-34 | Quellen anhängen ohne Dubletten |
| R-34 | Einzelne Szene behält ID und Bild, Kurzfassung lässt YouTube stehen |
| R-35 | KI kann nichts selbst bestätigen |
| R-36 | Prompts enthalten Angaben und Regeln |
| R-40 | Alle HeyGen- und Paketwege sind gesperrt |
| R-41 | Bildregeln und Beleg |
| R-41 | Aussage verliert den Beleg, wenn die Quelle gelöscht wird |
| R-42 | Neue Aussage kann nicht geprüft angelegt werden |
| R-42 | Reihenfolge, Einblendung und Löschen heben den Wortlaut auf |
| R-42 | KI-Änderung hebt den Wortlaut auf, Notiz und Regie nicht |
| R-42 | Geänderte Quelle gilt nicht mehr als geprüft |
| R-50 | Zu langer Text wird abgelehnt statt gekürzt |
| R-51 | Alle Seiten, nur fertige Looks |
| R-51, R-52 | Fehlender Schlüssel oder Avatar |
| R-52 | Unbekannter Preis bleibt unbekannt |
| R-53 | Bestätigung gilt nur einmal |
| R-53 | Bestätigung verfällt nach Änderung und gilt nur für ihr Format |
| R-54 | Ausgabeeinstellungen je Format |
| R-54 | Professioneller Stimmklon ohne Modell, sonst mit Engine |
| R-54 | Bildszenen: hochladen, Text oder Dauer, nie beides |
| R-54 | Grenzen: 50 Szenen, 5.000 Zeichen, leerer Avatartext |
| R-54 | Sprechtext zeichengenau |
| R-55 | Video Agent bis zur fertigen Datei |
| R-56 | Verbindungsabbruch: unklar, gleicher Schlüssel, keine Automatik |
| R-57 | Fehlgeschlagener Render nennt den Grund |
| R-57 | LinkedIn nimmt die Fassung mit Untertiteln, YouTube die ohne |
| R-58, R-74 | Falscher Schlüssel: klare Meldung, Schlüssel nirgends sichtbar |
| R-60 | Kapitel steigen an und passen zur Dauer |
| R-60 | KI-Hinweis in der Videosprache |
| R-61 | ZIP enthält das fertige Video |
| R-70 | Nur auf 127.0.0.1 erreichbar |
| R-71 | Formular-Typen und CORS |
| R-72 | Keine Pfade aus dem Datenordner heraus |
| R-73 | Content-Security-Policy ohne unsafe-inline für Skripte |
| R-73 | KI kann keinen gefährlichen Link einschleusen |
| R-73 | Eingeschleustes HTML und gefährliche Links bleiben Text |
| R-74 | Kein Schlüssel und keine private Adresse im Build |
| R-81 | Konflikt: Eingabe bleibt, Meldung erscheint |
| R-81 | Schnelles Tippen verliert nichts |
| R-82 | Verschieben per Tastatur, Hinzufügen, Löschen |
| R-82 | Teilen an der mittleren Satzgrenze |
| R-83 | Quellen neben Aussagen, kein Sammelknopf, Punkte benannt |
| R-84 | Render aus der Oberfläche mit Preisangabe |
| R-85 | Fehlendes Programm: Hinweis auf Zwischenablage |
| R-86 | Lernlog anlegen |
| R-89 | Barrierefreiheit (axe, WCAG A/AA), dunkel |
| R-89 | Barrierefreiheit (axe, WCAG A/AA), hell |
| R-89 | 375 Pixel ohne seitliches Scrollen |
| R-93 | Demo: Prüfregeln reagieren, KI und HeyGen sind aus |
| R-97 | Workflows mit geringsten Rechten |

## Ohne eigenen verdeckten Test

R-01, R-02, R-07, R-10, R-11, R-12, R-14, R-17, R-18, R-20, R-22, R-43, R-80, R-87, R-88, R-90, R-91, R-92, R-95, R-96, R-98.

Ein Teil davon ist durch die 27 offenen Tests abgedeckt, der Rest (Gestaltung, Texte, Anleitungen) durch deine Blindbewertung und meine Durchsicht.
