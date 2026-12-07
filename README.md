# Year Wrap

A website that turns a year of WHOOP data into a deck of story cards you can save and share.

Live site: https://wrap.naz3eh.com
Demo, no sign-in needed: https://wrap.naz3eh.com/demo

<p>
  <img src="docs/readme/favourite.png" alt="Favourite activity card: running, 61 sessions" width="260">
  <img src="docs/readme/recovery.png" alt="Recovery card: 67% average recovery, with a week by weekday grid" width="260">
  <img src="docs/readme/summary.png" alt="Summary card: the year's recovery mosaic and six stats" width="260">
</p>

Uses the official WHOOP API to read your data. Not affiliated with, endorsed by or sponsored by WHOOP.

## What's in a wrap

The deck has up to 17 story cards, in this order:

1. Favourite activity: the sport with the most sessions, its hours and its share of your training time.
2. Hours of training: the year's total, split by activity group, with kcal and sessions a week.
3. Hours in strength sessions: count, length, strain and the busiest strength week.
4. Hardest session: its strain out of 21 on a dial, with the time spent in each heart-rate zone.
5. Busiest week: the hours in it, against every other week of the year.
6. Distance: kilometres covered, by week, with the longest session.
7. Climb: metres climbed, the biggest climb and the top week.
8. Steps: the year's step count by month and the top day.
9. Heart-rate zones: hours in Z4 and Z5, and the time in each zone.
10. Recovery: the average, and every day as a green, amber or red cell.
11. Sleep: hours asleep a night, with bedtime and wake time week by week.
12. Nights: sleep efficiency, the stage split, cycles, disturbances and breathing rate.
13. Sleep need: what WHOOP said you needed against what you slept.
14. HRV: the average, the month by month line and resting heart rate.
15. Heart rate: the year's highest heart rate on a dial, with your average and resting rate.
16. Vitals: skin temperature and SpO2 by month.
17. Summary: your first name, the year's recovery mosaic and six stats.

A card without enough data for it is skipped, so a short history gives fewer cards. The sparse
demo persona, whose data starts in June, gets 12. Six of the cards (favourite, hardest, distance,
recovery, sleep and summary) also come in wide versions for X and for link previews.

## Privacy

- There is no database. The server keeps no WHOOP data.
- WHOOP data is read once per session, through the server, and turned into cards in your tab.
- No AI or machine learning runs on WHOOP data.
- There is no refresh token: the `offline` scope is not requested.
- The session cookie lasts no longer than the WHOOP access token.
- Disconnect calls `DELETE /v2/user/access` at WHOOP, then clears the cookies.

The full policy is at [/privacy](https://wrap.naz3eh.com/privacy).

## Demo data

The demo and the test renders use three synthetic personas, steady, grinder and sparse, made by a
seeded generator in `src/lib/demo/generate.ts`. No real person's data is in this repository.

## Stack

- Next.js (App Router) with React and TypeScript
- Tailwind CSS
- iron-session for the encrypted session cookie
- p-queue for pacing WHOOP API requests
- zod for checking API responses and stats
- next/og (Satori) for drawing the cards, opentype.js for text measurement, sharp for images
- fflate for the zip of all cards
- Vitest for tests, Playwright for browser checks, ESLint
- Deployed on Vercel

## Setup

These steps are done by hand, by the owner of the WHOOP developer account.

1. Install Node 22 or newer.
2. Go to https://developer.whoop.com and sign in with your WHOOP account. Create a Team if asked, then create an App.
3. Set the App name to the public site name, a contact email, and a privacy policy URL (the site serves one at `/privacy`).
4. Scopes, exactly these six: `read:recovery`, `read:cycles`, `read:sleep`, `read:workout`, `read:profile`, `read:body_measurement`.
5. Redirect URIs: `https://wrap.naz3eh.com/api/auth/callback` for production, and `http://localhost:3000/api/auth/callback` for local work. Each must match `WHOOP_REDIRECT_URI` exactly.
6. Copy `.env.example` to `.env.local` and fill it in; each variable is explained there. The client secret never goes in git.

New WHOOP apps allow 10 members on the Sandbox tier; moving up a tier is a review in the WHOOP developer dashboard.

Then `npm install`, `npm run dev`, and open http://localhost:3000.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm run test:prod` | Builds with production's variables only, starts the server and checks that every demo card returns a PNG for each persona at every size; then restarts with a refused base override and checks the demo still works |
| `npm run typecheck` | Generates route types, then `tsc --noEmit` |
| `npm run lint` | ESLint (`no-console` is an error in `src`) |
| `npm test` | vitest unit tests |
| `npm run fonts:build` | Rebuilds the static font instances and the web subsets in `src/assets/fonts/` |
| `npm run render:cards` | Renders each demo persona's deck (story size) and its X and OG cards into `renders/`, through the real card route |
| `npm run verify:renders` | Checks the size, edge strips and ground colour of every rendered card |
| `npm run verify:layout` | Checks every deck card, in every layout it can get and at the X and OG sizes: spacing, margins, art clear of text and chart marks, dead space, repeated numbers |
| `npm run compare:cards` | Writes side-by-side sheets of each card across the three personas into `renders/compare/`, and fails on any reference-kit colour or banned phrase |
| `npm run render:training` | Renders each persona's deck from a running dev server into `renders/training/` |
| `npm run art:fallback` / `npm run art:report` | Rasterises the fallback illustrations; lists which art is real and which is fallback |
| `npm run fake-whoop` | Local fake WHOOP OAuth and API server on port 4100 |
| `npm run e2e:fake` | Signs in against the fake server in headless Chromium and runs the whole flow |
| `npm run ux:capture` | Site screenshots at 390x844 into `renders/site/` (landing, card 01, the middle card and the end screen per persona, both error states); fails on retired copy or a wrong card |

## Trying the whole flow without WHOOP credentials

1. `npm run fake-whoop` (optionally `FAKE_429_EVERY=7` to return a 429 on every seventh request,
   `FAKE_PERSONA=grinder` or `sparse`, `FAKE_DENY=1` to act as if consent was refused).
2. In `.env.local` set any non-empty `WHOOP_CLIENT_ID` and `WHOOP_CLIENT_SECRET`,
   `WHOOP_REDIRECT_URI=http://localhost:3000/api/auth/callback`, a real `SESSION_SECRET`, and
   `WHOOP_API_BASE=http://localhost:4100/developer`, `WHOOP_OAUTH_BASE=http://localhost:4100/oauth/oauth2`.
3. `npm run dev`, open http://localhost:3000 and press Sign in with WHOOP, or run `npm run e2e:fake`.

Remove the two override variables before using real credentials.

## Training totals: an assumption

WHOOP logs some activities that are not exercise. Training totals, the favourite activity and
every training card leave these out: meditation, sauna, ice bath, massage therapy, percussive
massage, air compression, watching sports, gaming, cooking, cleaning, yard work, manual labor,
high stress work, dedicated parenting, stroller walking, babywearing, toddlerwearing, coaching,
public speaking, stage performance, musical performance, caddying, commuting, the generic
"activity", and the four operations activities (tactical, medical, flying, water). The list is in
`src/art/categories.ts`. The hardest-session card still considers every scored workout.

The public API has no exercise names, sets, reps or weights for Strength Trainer sessions. The
lifting card reports time and effort in strength sessions (count, hours, strain, heart-rate zones),
never weight lifted.

## Function duration

Vercel's Hobby plan allows `maxDuration` up to 300 seconds (Vercel docs, read 2026-12-05). The
WHOOP proxy route (`/api/whoop/[resource]`) uses 300, so a request can wait out 429 backoff inside
one call; any single wait over 30 seconds is handed back to the browser, which waits and asks
again. The card route uses 60.
