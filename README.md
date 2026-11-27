# Derek's Game Lab

One hub for Derek's 4 games — testers play, tap stars, and say what they liked / didn't like / would change. Derek reads the results page to decide what to fix next.

**Games:** Nallystake Online, Duelgame Online, Duel Mix Online, Duel Me (Play links in `server.js` / `public/index.html`).

## Run locally

```bash
npm install   # no dependencies — this is a no-op sanity check
npm start     # http://localhost:3000  (PORT env var overrides)
```

- Tester page: `/` (`public/index.html`)
- Derek's results: `/results.html` — comparison table (plays, feedback count, avg Fun / Easy / Looks / Play-again, % "I'd play more"), top liked/disliked themes per game, and all recent comments.

## API

- `POST /api/feedback` — JSON `{ gameId, testerName?, ratings:{fun,easy,looks,again} (1–5), verdict:"more"|"maybe"|"not", liked, disliked, idea }`
- `GET /api/summary` — per-game counts, average ratings, verdict counts, recent feedback (newest first, cap 200), top liked/disliked themes (word/phrase counts, top 8), plus overall totals/themes.
- `POST /api/play` — `{ gameId }`, counts a Play click. `GET /api/plays` returns the counts.

## Data

Feedback is appended to `data/feedback.json`; play counts live in `data/plays.json`. Both are created automatically if missing.

> **Render free disk is ephemeral:** on Render's free plan the filesystem resets on redeploy/restart, so saved feedback will be lost when the service redeploys. Future upgrade: move feedback storage to a database via a `DATABASE_URL` (same Neon pattern as nallystake-online) so feedback survives deploys.

> **Results page has no password** in v1 (kept simple, like the rest of the Lab). Don't share the `/results.html` link publicly if that matters — anyone with it can read the comments.

## Deploy (same pattern as Derek's other games)

1. Create a new GitHub repo (e.g. `game-lab`) and push this folder to it:
   ```bash
   git init && git add . && git commit -m "Derek's Game Lab"
   git remote add origin <new repo URL> && git push -u origin main
   ```
2. In Render: **New → Blueprint**, pick the repo — `render.yaml` creates the free `game-lab` web service (`npm install` build, `npm start`).
3. Wait for the first deploy to go **Live**, then open the Render URL and check: homepage shows all 4 games, a Play button opens the right game, submit a test feedback, and confirm it appears on `/results.html`.

Zero external dependencies — plain Node (`http`/`fs`/`path` only), no build step.
