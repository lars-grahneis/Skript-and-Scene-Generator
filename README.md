# Avatorium

[Deutsch](README.de.md) · [Specification](docs/SPEC.md) · [MIT](LICENSE)

Plan a medical teaching video around one learning objective. Link individual claims to sources, edit a landscape lesson and a portrait short, then review the wording and image rights before producing a video. The interface is German. Scripts can be German or English.

**[Try the demo](https://lars-grahneis.github.io/Skript-and-Scene-Generator/)** in your browser, no account needed. AI and HeyGen calls are switched off there.

![Scene timeline in dark mode](docs/screenshots/dark-1440.png)
[Light mode](docs/screenshots/light-1440.png) · [Mobile](docs/screenshots/light-375.png)

## Run locally

Use Node.js 22 or newer and npm in the project directory. On Windows, run all commands and optional CLIs inside the same WSL2 distribution.

```sh
npm ci
npm run doctor
npm run build
npm start
```

Open [Avatorium](http://127.0.0.1:4317). You can work manually without accounts. For optional settings, copy [.env.example](.env.example) to `.env` and restart. Environment variables take precedence. Keep the data directory outside build directories. Back up the entire directory, including media and saved requests. Run one server per directory.

## Privacy and billing

- The server binds to loopback. Local files are unencrypted. Never expose the server, enter patient information or include confidential material. Check image metadata yourself.
- Optional Claude and Codex calls use your existing CLI sign-ins. Install and sign in separately under an eligible plan. Check usage limits and provider rules. Avatorium removes common API key variables from child processes. Verify CLI billing settings yourself. Prompts can send notes, sources and draft content to the selected provider. Clipboard use puts you in control of that transfer.
- HeyGen uses a separate API wallet. Set HEYGEN_API_KEY locally. HEYGEN_USD_PER_MINUTE is an optional manual estimate. Confirming sends content and any required images and can incur charges. Check ambiguous jobs in HeyGen before retrying. The same key is reused for up to 24 hours.
- Human review remains essential. The app cannot verify evidence, consent or clinical accuracy. Timing is approximate. Test coverage uses simulated services. Real provider behavior may differ. Add Studio overlays and publish manually.

## Demo and checks

`npm run build:demo` writes a standalone example to `dist-demo/`. Serve that directory with a static HTTP server. Edits are lost on reload. GitHub Pages deployment is manual from the default branch. Select GitHub Actions as the Pages source.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run build:demo
npm run test:integration
npx playwright install chromium
npm run test:browser
node --test tests/acceptance/*.test.mjs
```

The acceptance suite also needs Python 3. See the German guides for [avatar setup](docs/avatar-anlegen.md) and [publication](docs/erstes-video.md).

## How this app was built

Claude Code and Codex each built the app from the same [specification](docs/SPEC.md), without intervention. The decision rule was fixed in advance: hidden acceptance tests first, then a blinded rating.

| | Claude Code | Codex |
|---|---|---|
| Hidden requirements met, first submission | 45 of 45 | 42 of 45 |
| Blinded rating, maximum 25 | 22 | 25 |

The gap in the hidden tests was below the preset threshold of 10 percentage points, and all three failures traced back to overly strict tests. The blinded rating therefore decided, and this repository continues with the Codex version. One run per tool and one rater make this a case comparison. It does not show which model is better in general.

Details in German: [results and limitations](docs/vergleich/ergebnisse.md) · [protocol](docs/vergleich/protokoll.md) · [workflow](docs/arbeitsablauf.md)

Lars Grahneis, Assistenzarzt Pathologie, Universitätsklinikum des Saarlandes (UKS), Homburg

Privates Projekt, kein Angebot des UKS.
