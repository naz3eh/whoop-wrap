# Year Wrap

A website that turns a year of WHOOP data into a set of shareable story cards. A person signs in
with WHOOP in the browser, the site reads their year through the official WHOOP API v2, and the
cards are built in the same tab. Nothing is stored on the server.

Uses the official WHOOP API to read your data. Not affiliated with, endorsed by or sponsored by WHOOP.

## Setup

These steps are done by hand, by the owner of the WHOOP developer account.

1. Install Node 22 or newer.
2. Go to https://developer.whoop.com and sign in with your WHOOP account. Create a Team if asked. Create an App (new apps start on the Sandbox tier, 10 members).
3. Set the WHOOP App name to the public site name, a contact email, and a privacy policy URL (the site serves one at `/privacy`).
4. Scopes: `read:recovery`, `read:cycles`, `read:sleep`, `read:workout`, `read:profile`, `read:body_measurement`. Nothing else.
5. Redirect URIs: `http://localhost:3000/api/auth/callback` for local work (if the dashboard rejects it, use a Vercel preview URL instead), and `https://{production host}/api/auth/callback` once you know the production host. Each must match `WHOOP_REDIRECT_URI` exactly.
6. Copy the Client ID and Client Secret into `.env.local`. The secret never goes in git or in chat.
7. Generate the cookie secret with `openssl rand -base64 32` and put it in `.env.local` as `SESSION_SECRET`.

Then `npm install`, `npm run dev`, and open http://localhost:3000.

## Environment variables

`.env.example` lists all of them, with empty values and these comments. Copy it to `.env.local`.

| Name | Required | What it is for |
|---|---|---|
| `WHOOP_CLIENT_ID` | yes | OAuth client id from the WHOOP developer dashboard |
| `WHOOP_CLIENT_SECRET` | yes | OAuth client secret, server-side only |
| `WHOOP_REDIRECT_URI` | yes | The exact redirect URI registered in the dashboard, ending in `/api/auth/callback` |
| `SESSION_SECRET` | yes | 32 or more characters, from `openssl rand -base64 32`. Encrypts the session cookie |
| `NEXT_PUBLIC_SITE_URL` | yes | Public origin of the site, used for metadata and the OG image URL |
| `NEXT_PUBLIC_SITE_HOST` | yes | Bare host shown in the card footer pill, for example the domain without `https://` |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | yes | End-user support contact shown on the privacy page (WHOOP terms require one) |
| `WHOOP_API_BASE` | no | Test override for the API base. Default `https://api.prod.whoop.com/developer`. Used by the fake WHOOP server |
| `WHOOP_OAUTH_BASE` | no | Test override for the OAuth base. Default `https://api.prod.whoop.com/oauth/oauth2`. Used by the fake WHOOP server |
| `UPSTASH_REDIS_REST_URL` | no | Shared rate limiter (milestone 6). Stores counters only, never WHOOP data |
| `UPSTASH_REDIS_REST_TOKEN` | no | Pair of the line above |

In production (`NODE_ENV=production`) the server refuses to start if `WHOOP_API_BASE` or
`WHOOP_OAUTH_BASE` is set to anything other than the official `https://api.prod.whoop.com` host.
Without the OAuth variables the site still runs, with sign-in turned off and the demo working.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run build` / `npm start` | Production build and server |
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
