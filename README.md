# Year Wrap

A website that turns a year of WHOOP data into a set of shareable story cards. A person signs in
with WHOOP in the browser, the site reads their year through the official WHOOP API v2, and the
cards are built in the same tab. Nothing is stored on the server.

Uses the official WHOOP API to read your data. Not affiliated with, endorsed by or sponsored by WHOOP.

## Requirements

- Node 22.13 or newer
- Python 3 (only to rebuild the fonts with `npm run fonts:build`)

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | vitest unit tests |
| `npm run fonts:build` | Rebuilds the static font instances in `src/assets/fonts/` |

The setup steps, environment variables and data-handling notes are completed in later milestones
of `docs/BUILD_LOG.md`.
