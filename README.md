# Avatorium

[Deutsche Fassung](README.de.md)

Avatorium turns a teaching topic into a fact-checked script, a scene plan and a video with your own HeyGen avatar. It is built for one medical teacher working on their own computer. The interface is in German; videos can be in German or English.

Nothing reaches HeyGen until every factual claim has a source and has been ticked off by you.

![Scenes view with the timeline: every scene is as wide as it is long](docs/bilder/szenen-dunkel.png)

| Review (light theme) | On a phone |
|---|---|
| ![Review view with claims, sources and open points](docs/bilder/pruefung-hell.png) | <img src="docs/bilder/szenen-mobil.png" alt="Scenes view at 375 pixels" width="260"> |

## How it works

1. **Topic:** title, one learning objective, audience, target length.
2. **Sources:** added by hand or suggested by AI, then opened and confirmed by you.
3. **Script:** sections, plus each factual claim listed separately with its source.
4. **Scenes:** a timeline for YouTube (16:9, 4–8 minutes) and LinkedIn (9:16, 60–90 seconds).
5. **Review:** the server blocks HeyGen while anything is open. Editing a claim or the spoken text cancels its confirmation.
6. **Video:** copy a prompt, or send a Studio or Video Agent job after seeing length and price.
7. **Learning log:** one insight per video.

## Quick start

Requires Node.js 22 or newer. On Windows, use WSL2.

```bash
npm ci
npm run build
npm start
```

Then open <http://127.0.0.1:4317>. `npm run doctor` checks your setup (output in German).

All settings are optional. To change them, copy `.env.example` to `.env`. For AI tasks, install `claude` or `codex` and sign in there, or use the clipboard mode with any chat. For direct rendering, set `HEYGEN_API_KEY`.

Guides (German): [create your avatar](docs/avatar-anlegen.md), [your first video](docs/erstes-video.md).

## Limits

- The HeyGen formats come from its documentation. They were tested against a local replica, **not with a real, paid render**.
- Speaking rates (130 words per minute in German, 150 in English) are starting values without evidence. Record real lengths in the learning log.
- HeyGen Studio has no text overlays. The app exports them with timestamps so you can add them by hand.
- The Video Agent may change your wording. Only Studio sends the spoken text scene by scene.
- The app cannot judge whether a source supports a claim. That remains your job.
- There is no upload to YouTube or LinkedIn, no video editing and no multi-user mode.

## Privacy

- The server listens on `127.0.0.1` only. Projects are JSON files in `./data`; there is no telemetry.
- AI tasks send topic, notes, sources and script to Anthropic or OpenAI. Rendering sends spoken text and images to HeyGen. **Never enter patient data.**
- The HeyGen key stays on the server and is removed from responses and logs.
- Histological images need a source and confirmed anonymisation. AI-generated histology is blocked.

## Subscription rules

Avatorium starts the official `claude` and `codex` programs under your own login. It has no login of its own, reads no credentials and removes API keys from their environment, so nothing is billed by usage through those keys.

Providers can change how such automated calls count towards a plan. Check the current rules before heavy use, and do not share your login: [Claude: Agent SDK and `claude -p` with a plan](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan), [Claude Code: legal and compliance](https://code.claude.com/docs/en/legal-and-compliance), [Codex: authentication](https://developers.openai.com/codex/auth). HeyGen API credit is separate from a HeyGen website plan.

## Development

```bash
npm run typecheck && npm run lint && npm test
npm run build && npm run build:demo
npm run test:acceptance
```

`shared/` holds the rules used by server, interface and demo, `server/` the local API, `web/` the React interface. `dist-demo/` is a static demo that runs under any path. To publish it, set the source under *Settings → Pages* to *GitHub Actions* and run the workflow "Demo veröffentlichen". The specification is in [docs/SPEC.md](docs/SPEC.md).

## Credits and licence

Lars Grahneis, Assistenzarzt Pathologie, Universitätsklinikum des Saarlandes (UKS), Homburg

Privates Projekt, kein Angebot des UKS. (Private project, not a service of the UKS.)

[MIT License](LICENSE). The bundled fonts Archivo and Martian Mono are under the SIL Open Font License, see [web/public/lizenzen.txt](web/public/lizenzen.txt).
