# Abnahmetests

Prüfen die gebaute App von außen gegen [`docs/SPEC.md`](../../docs/SPEC.md). Sie brauchen Node 22, Python 3 (nur zum Lesen der ZIP-Datei) und für die Oberfläche Playwright mit Chromium. Echte Aufrufe an Claude, ChatGPT oder HeyGen gibt es nicht; `fakes/` bildet sie nach.

```bash
npm ci && npm run build && npm run build:demo
node --test tests/acceptance/*.test.mjs
```

Ohne Playwright werden die Oberflächentests übersprungen. Das gehört dann in den Abschlussbericht. Die Tests decken nicht jede Anforderung ab; maßgeblich ist die Spezifikation.
