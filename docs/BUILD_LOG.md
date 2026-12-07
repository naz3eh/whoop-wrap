# Build log

## Milestone 0: scaffold

- Project folder: `~/code/whoop-wrap` (Nazeeh asked to build in this folder instead of
  `~/code/year-wrap`). The package name is `year-wrap`.
- Reference files: on 2026-12-05 `design/refs/` did not contain `vraj-01.jpg` to `vraj-13.jpg`,
  `yearbeat-01.png` or `tobi-whoop-ui-01.png`. Nazeeh said to continue. `vraj-kit-DESIGN.md` was
  copied from `kit/DESIGN.md` in https://github.com/vrajdesai78/fitness-wrap (MIT, commit
  28094c08). The thirteen story images are still needed before the card milestone.
- Node v22.16.0. Versions installed (all checked with `npm view` on 2026-12-05): next 16.5.0,
  react 19.3.1, iron-session 9.1.1, p-queue 10.0.0, zod 4.6.7, opentype.js 2.0.0, fflate 0.8.3,
  lucide-react 1.88.0, tailwindcss 4.3.5, vitest 5.1.2, sharp 0.35.6, tsx 4.23.15,
  @playwright/test 1.65.2.
- TypeScript: 7.0.2 is the newest, but `typescript-eslint` 8.74.0 (used by eslint-config-next
  16.5.0) declares `typescript >=4.8.4 <6.1.0`. Chose 6.0.3, the newest version both accept.
- create-next-app 16.5.0 turns on `cacheComponents` and `partialPrefetching` by default. Turned
  both off: every WHOOP route reads cookies per request, Cache Components forbids the `runtime`
  segment export, and nothing in this site benefits from prerendered dynamic data. Static pages
  still prerender.
- `next/font/google` replaced with `next/font/local` on the bundled Inter and Bricolage files,
  so builds and pages never contact a font CDN.
- Fonts: built with `scripts/build-fonts.sh`. Measured metrics match the prompt: Bricolage
  condensed ascent 930, descent 270, em 1000; Inter ascent 1984, descent 494, em 2048.
- Bricolage optical size: built instances at opsz 96, 48, 24 and 12 and compared advance widths
  and bounding boxes of digits, `%`, `.` and lowercase letters against the
  `BricolageCond-ExtraBold.ttf` shipped in Vraj's kit. opsz 96 differs by 0 units on every glyph
  checked; 48, 24 and 12 are looser (digit advances 7 to 17 percent wider). Kept opsz 96. This
  replaces the visual check against `vraj-01.jpg`, which was not available.
- `.claude/settings.json` sets `"includeCoAuthoredBy": false`.
- Gate: typecheck, lint, build passed.

## Milestone 1: demo data, stats, copy

- Schemas (`src/lib/whoop/schemas.ts`) were written from `docs/whoop-openapi.json`. `score` is
  optional everywhere and unknown fields pass through (`z.looseObject`). The profile schema keeps
  `first_name` and drops every other field at parse time, so the email never enters memory past
  the parser.
- Day model: the day of a cycle is the local date of its midpoint in its own offset; an open
  cycle ends at `asOf`. When two cycles land on one day, the longer one is the primary cycle and
  supplies strain, recovery and nightly sleep (naps from either still count as naps). A sleep
  whose cycle was not fetched falls back to the local date it ended. A workout belongs to the
  cycle whose [start, end) holds its start, else to the local date of its start.
- Month status is `full`, `partial` or `empty`. Low and high month picks use full months only and
  return nothing when fewer than two full months have values or the values tie, which triggers
  the neutral caption.
- Median sleep onset is taken in "minutes after noon" so that 23:30 and 00:30 average sensibly.
- Streak headline: the prompt's `{n} green days in a row, and counting` is used only when the
  streak runs to the last scored day. Otherwise the copy says `..., the longest run`, so the
  headline never states something the numbers do not show.
- Comparison card (08): route lengths (marathon, Appalachian Trail, Great Wall) and film runtimes
  (Lord of the Rings theatrical, Harry Potter series) come from Wikipedia, read 2026-12-05, with
  the source sentence noted next to each constant. The route or film whose ratio is closest to 1
  (in log terms) is picked. Food energy (option b) is left out: USDA FoodData Central did not
  resolve from this machine and no other page read gave a per-item value. The Lord of the Rings
  extended total is stated as both 683 and 686 minutes on the page, so only the theatrical 558 is
  used.
- Recovery bands: no readable WHOOP page states the cut-offs (developer recovery page has none,
  the Locker article returned 403, support articles need JavaScript). Using 0 to 33, 34 to 66,
  67 to 100 as a marked assumption in `src/config/recovery.ts`; no threshold number is printed.
- X web intent: X's docs (docs.x.com, post button guide) document `https://x.com/intent/tweet`
  with `text`, `url`, `hashtags`, `via`, and say the text appears pre-selected in the composer.
  `x.com/intent/post` is not documented, so the site will use `x.com/intent/tweet`.
- Sleep definition: the developer sleep page does not define total sleep. This build uses light +
  slow-wave + REM. The page's example values give neither that sum nor in-bed minus awake.
- First names: the browser cannot load the fonts, so `defaultHasGlyph` is a set of 109 lowercase
  letters measured with opentype.js `hasChar` to exist in all four font files (Bricolage lacks
  some Latin Extended-A letters such as U+0109). A test re-checks every one against the fonts.
  Names over 20 characters are truncated rather than replaced.
- Demo personas (asOf 2026-12-05T18:00Z): steady comes out as The Metronome with a 34-day green
  streak, grinder as The Grinder, sparse as The Weekend Warrior (starts Jun 11, so June is
  partial). The persona copy test forces each of the six types through generator overrides.
- `vitest.config.ts` renamed to `.mts` to avoid Vite's CommonJS loader warning.
- Gate: 113 tests pass, typecheck, lint and build pass.

## Milestone 2: cards

- References: `vraj-01.jpg` to `vraj-13.jpg` are still not in `design/refs/`, so the card-by-card
  comparison against them has not been done and `npm run compare:cards` exits 1 listing the
  missing files. What the cards were built from instead: `vraj-kit-DESIGN.md` (exact px spec),
  the kit's two rendered fixtures (`__tests__/fixtures/recap-story.png` and `recap-x.png`, copied
  to the ignored `design/refs/kit/`) and the geometry in the kit's `kit/render_cards.py` (read, not
  run), which gives the hero proportions: number placement, chart baselines, chip and pill sizes,
  the X hero layout. All card code here is new TypeScript and satori.
- Commit grouping: the frame and all eleven heroes share files, so the three planned commits
  (01 to 03, 04 to 07, 08 to 11 plus X and OG) are one commit.
- Text measurement: opentype.js 2.0 `getAdvanceWidth` throws on Inter (`substitutionType 62
  lookupType 6 substFormat 2 is not yet supported`) because it always runs GSUB. Measurement is
  done glyph by glyph with GPOS kerning instead (`advance()` in `src/cards/fonts.ts`). opentype.js
  2.0's ESM build has no default export, so it is imported by name.
- `topForBaseline` checked on a real render (steady story 01): the lowest ink row of the meta
  row, captions, label row, timeline and first detail line is exactly one pixel above the
  intended baseline (306, 1293, 1451, 1507, 1581). Footer text and pill share the centre y 1802;
  the pill spans 1764 to 1839.
- `npm run typecheck` now runs `next typegen` first, because route handlers use the generated
  `RouteContext` type.
- Defects found in the first full render and fixed:
  1. The ink footer pill disappeared on the forest ground (cards 07 and 10) and had weak contrast
     on blue (04). On cards whose text is lime the pill now takes the text colour with ink type.
     This follows Vraj's DESIGN.md ("The footer pill is lime with ink type, matching the other
     lime-ink cards") and departs from the prompt's "solid ink pill" for those four cards.
  2. The closing card's pink circle crossed 16 px into the left margin. Moved to start at the
     margin; `verify:renders` caught it.
- X cards drop the trailing full stop from the inline unit (it is kept on story unit lines), as
  in Vraj's X cards.
- Persona pills show the type without "The" so the six fit two columns at 34 px.
- `verify:renders`: 69 of 69 pass (dimensions, flat ground in the margins, top strip and bottom
  80 / 48 px, not empty).
- Production check: `next build` then `next start`: demo GET returns 1080x1920, 1200x675 and
  1200x630 PNGs with a long cache header; `heatmap&size=x` and unknown ids give 404; POST with a
  20 KB WrapStats body returns a PNG with `no-store`; a malformed body gives 400 and a 300 KB body
  413. The route's trace file lists all four fonts.

## Milestone 3: site and viewer

- Landing (`/`): Bricolage lowercase headline, a fanned stack of three real demo cards (heatmap,
  summary, persona) through `next/image` (spreads on hover, focus or tap), the plain-text
  "Sign in with WHOOP" button to `/api/auth/login`, a "See a demo" link, the disclaimer and a
  privacy link. At 390x844 everything fits one screen; at 1440x900 it is two columns.
  `images.localPatterns` allows exactly those three card URLs and nothing else
  (`_next/image` for another card returns 400).
- `/demo`: the synthetic year goes through `demoPageSource` (25 per page, 40 ms delay), the same
  `buildWrap`, stats, copy and card route as a real wrap. The progress screen shows per-resource
  record counts, a skeleton and a running workout count as the teaser.
- Story viewer: 9:16 frame capped by the viewport, cards POSTed to `/api/card/[id]` and shown
  as decoded blob URLs, prefetch at concurrency 3 nearest-first, segmented progress, 6 s
  auto-advance, tap zones (left third back), press and hold to pause, swipe, arrow keys, pause on
  hidden tab, no auto-advance under prefers-reduced-motion, card transitions of 200 ms. Per-card
  Download and Share (Web Share with files, download fallback with a toast), Download all, an end
  screen with Download all, Share summary, Replay and an editable caption draft with Copy and an
  Open X link to `x.com/intent/tweet` (the documented intent). Toasts last 2 s. Body scroll is
  locked behind the viewer; pinch zoom is kept (`touch-action: pinch-zoom`). Lime focus rings.
- Download all builds a zip in the browser with fflate (stored, PNGs are already compressed).
  Checked in headless Chromium: `year-wrap-2026.zip` holds the 11 story PNGs, the 6 X PNGs and a
  README; a single card downloads as `year-wrap-2026-01-sleep.png`.
- Privacy page describes what the code does: the five scopes, first name only, fetch and discard,
  the encrypted httpOnly cookie that lasts as long as the token, session storage, revoke on
  disconnect, no analytics, no AI on data. The contact line uses `NEXT_PUBLIC_SUPPORT_EMAIL` and
  says so plainly when it is unset.
- Metadata: title template, description, Open Graph and X card tags. The image is the demo
  summary OG card (synthetic data). `metadataBase` comes from `NEXT_PUBLIC_SITE_URL`; unset, it
  falls back to `http://localhost:3000`, so it must be set on Vercel.
- Site fonts are WOFF2 Latin subsets (about 20 KB each) built by `scripts/build-fonts.sh`; the
  card renderer keeps the full TTFs.
- UX gate: `npm run ux:capture` (Playwright Chromium installed into `node_modules` with
  `PLAYWRIGHT_BROWSERS_PATH=0`, no global cache) writes landing, progress, three cards, end
  screen and two error states at 390x844 and 1440x900 into `renders/site/`. It also checks that
  the sign-in button is above the fold and that every visible control is at least 44x44 px; both
  pass. The only console errors are the 500s the script forces to show the card error state.
- Lighthouse 13 mobile (devDependency, run with the same Chromium) against `next start`:
  `/` performance 99, accessibility 100, best practices 100, SEO 100;
  `/demo` 100, 100, 100, 100. Remaining notes are unused JavaScript (about 90 KB estimated) and
  150 ms of render-blocking CSS.
- Self-critique after the first capture, and the three weakest points fixed:
  1. The "paused" badge sat on the card's footer date, then (moved up) on the headline. Removed;
     the pause button shows the state and a screen-reader live region announces it.
  2. The fanned stack ran off both edges of a 390 px screen, and on desktop the page was a
     stretched phone column. The fan is tighter and the desktop layout is two columns.
  3. `/demo` had no `main` landmark (accessibility 98). The viewer root is now `main`.
  Also: the progress teaser now updates while workouts load instead of only at the end, and the
  progress skeleton is smaller so the counts stay above the fold.
- Not done here, on purpose: the "Disconnect" button appears only on `/wrap` (M4). Share falls
  back to a download on desktop browsers without file sharing, which is said in the toast.
- Tests: 131 pass (new: caption draft for all three demo personas, X intent encoding, file names).

## Milestone 4: OAuth, request queue, live data flow

- Routes: `GET /api/auth/login` (8-character state from `crypto.randomBytes` with rejection
  sampling, cookie `yw_oauth` httpOnly, SameSite Lax, path `/api/auth`, 600 s, 303 to the
  authorize URL with the five read scopes), `GET /api/auth/callback` (`?error` goes to
  `/?error=denied` with nothing echoed; state compared with `timingSafeEqual`; code exchanged
  with `client_id` and `client_secret` in a form body; profile read once, first name kept;
  iron-session `yw_session` holding `{ accessToken, expiresAt, firstName }` with `ttl` and
  cookie `maxAge` both equal to `expires_in`), `GET /api/whoop/[resource]` (zod on resource
  and `nextToken`, server sets `limit=25` and `start`, `no-store`, 401 to `session_expired`,
  429 to `rate_limited` with `retryAfterSeconds`, other failures to `whoop_unavailable` 502,
  `maxDuration` 300), `POST /api/auth/logout` (same-origin `Origin` required, revoke, then both
  cookies cleared, returns `{ ok, revoked }`).
- Cookies set through `cookies()` in a route handler do reach a returned `NextResponse.redirect`
  in Next 16.5 (checked with curl: `Set-Cookie: yw_oauth=...; Path=/api/auth; Max-Age=600;
  HttpOnly; SameSite=lax` on the 303).
- Queue (`src/lib/whoop/queue.ts`): one module-level p-queue (concurrency 4, 90 starts per 60 s).
  Token, profile, collections and revoke all go through it. A 429 pauses the queue for the
  larger of `X-RateLimit-Reset`, `Retry-After` (seconds or HTTP date) and backoff (1, 2, 4 s up
  to 30 s) plus up to 250 ms jitter, then retries, at most 6 attempts. A wait longer than 30 s is
  handed back to the browser as `rate_limited` instead, so one function call cannot sit for
  minutes on a daily-window reset. When `X-RateLimit-Remaining` is 5 or lower the queue holds the
  next dispatch until the reset.
- Production guard: `src/instrumentation.ts` calls `resolveBases()` at startup. Checked:
  `next start` with the fake-server overrides in `.env.local` fails with "WHOOP_API_BASE is set
  to a non-WHOOP host in production" and serves 500; without them it serves 200, and with no
  OAuth settings `/api/auth/login` goes to `/?error=config`.
- `/wrap`: the server reads the session and passes only `signedIn` and the first name. The
  browser uses stored `yw_stats` from sessionStorage if valid, otherwise builds through the proxy
  (`src/lib/wrap/proxy-source.ts`: waits out `rate_limited`, up to 12 waits; 3 tries on upstream
  errors; 401 gives the "your WHOOP session ended" screen). Only `WrapStats` is stored. Disconnect
  posts to logout, clears sessionStorage and goes to `/?status=disconnected` or
  `disconnected_local` when WHOOP did not confirm the revoke.
- Fake WHOOP (`npm run fake-whoop`, `scripts/fake-whoop.ts`): OAuth auth redirect, token, the
  four v2 collections with `limit`, `start`, `end`, `nextToken`, profile (with an email field the
  app must drop) and revoke, `X-RateLimit-*` headers, `FAKE_429_EVERY`, `FAKE_DENY`,
  `FAKE_PERSONA`, `FAKE_EXPIRES_IN`. It logs method and path only.
- Gate (`npm run e2e:fake`, Playwright against `next dev` on :3000 and the fake on :4100):
  sign in lands on `/wrap`; `yw_session` is httpOnly, SameSite Lax, 3600 s; the viewer appears;
  sessionStorage holds only `yw_stats` and localStorage is empty; card 1 downloads as
  `year-wrap-2026-01-sleep.png`; disconnect lands on `/?status=disconnected` with no cookies and
  empty sessionStorage; `/wrap` then shows the session-ended screen.
  With `FAKE_429_EVERY=7`: 64 requests reached the fake, 9 backoffs of about 2 s were logged
  (one on the revoke), all 51 proxy pages returned 200 and the wrap completed in 18 s.
- Defects found in the gate and fixed:
  1. React's dev double mount started two builds; the first kept running, doubled the WHOOP
     calls (102 for 51 pages) and ran into the 90-a-minute cap (83 s). Builds are now abortable
     and the effect cleanup aborts the unfinished one: 51 calls, about 1 s on the fake.
  2. After a 429 the request hung: `Response.body.cancel()` never settled in Node here. The body
     is now drained with `arrayBuffer()`, and the retry runs.
- Next's dev request log prints request URLs, including the `nextToken` pagination cursor (not a
  credential). Our own logger prints only allow-listed fields; `next start` does not log requests.
- Tests: 154 pass (new: base override guard, OAuth config, state shape and unbiased sampling,
  constant-time compare, backoff values, 429 header precedence, intervalCap of 90 with fake
  timers, recovery after two 429s with the queue paused, six-attempt limit, long wait handed
  back, low-remaining hold, authorize URL scopes without `offline`, page URL limit and start on
  v2 paths, browser rate-limit wait, session expiry, upstream give-up, abort).

## Reference comparison (vraj-01 to vraj-13)

- The references arrived in `design/refs/year-wrap-refs/`; `compare:cards` now looks there as
  well as in `design/refs/`. All thirteen were viewed, then the eleven story cards were compared
  side by side with their mapped reference (`renders/compare/`, steady persona).
- The frame (headline, meta row, captions, label row, timeline, details, footer) lines up with
  the references on all eleven. Gaps found and fixed:
  1. Streaks (and any line with "w," "W." or "Y,"): satori left about a letter's width of extra
     space after a word ending in those kerned pairs ("row,  the"). Reproduced in isolation:
     "rows," "ray," "rot," are fine, "row," "roW," "roY," are not. A zero-width joiner between a
     letter and a following comma or full stop removes it; a word joiner (U+2060) does not.
     `Text` adds the joiner when drawing (`kernSafe` in `src/cards/primitives.tsx`).
  2. Closing: with a two-line headline the hero "next one." ran into the blue circle. The hero
     size is now also limited so its last line ends 28 px above the circle.
  3. Persona: a one-word name left an empty band above the pills. The name is now centred in
     the space above the pills. The selected pill uses the card colour for its text, as on
     vraj-10, and the caption is "based on your year" so it stays on one line.
  4. Summary: labels are cream, as on vraj-12, so they read apart from the lime numbers.
  5. Ratios use the multiplication sign (1.7×, 0.53×) as on vraj-02 and vraj-05. All four
     fonts have the glyph.
  6. Compare: bar label reads "Appalachian Trail" (title case, no article) as on vraj-02, and
     the left caption is "shortest in february" on one line.
  7. Sleep: hero and headline show whole hours (2,624) once the total is 100 or more, like the
     whole-number heroes on the references; small totals keep one decimal.
- Left as is, on purpose: the sleep bars are nearly level because monthly average sleep varies
  little (7.6 to 7.9 hours); the axis starts at zero and is not cut to exaggerate it. The streak
  card shows up to 34 thin bars where vraj-06 shows ten labelled ones, because a green streak can
  be much longer than a 10k streak. `verify:renders`: 69 of 69 pass after the changes.

## 2026-12-07: training-first deck, retirement of the old cards, UI and UX gate

- Data fixes, each with a test: zones now count the same workouts as every other training card
  (`training.zones`, counted workouts only; the old `zones` stat also counted sauna and
  meditation, which made 433 against 369 for grinder); highlighted bars mark the week the text
  names (distance: the longest session's week; week: the busiest week); shown differences are
  computed from the rounded numbers on the card (sleep need gap, HRV and resting heart rate
  change, the load card's cardio hours against the lifting hero). A cross-card test in
  `src/lib/copy/consistency.test.ts` checks counts, hours, highlights, differences and
  repeated stats on neighbouring cards for all three personas.
- `verify:layout` now also fails when art covers any chart mark, when more than 30 percent of
  the content area under the headline is dead space, and checks the X and OG sizes.
- The old cards (heatmap, strain, sports, streaks, compare, persona, closing) and their copy,
  renderer and tests are gone; their stats stay. Story, X and OG all come from the deck. X and
  OG exist for favourite, hardest, distance, recovery, sleep and summary, in a wide layout.
- Viewer, end screen, zip and file names read the person's own deck (sparse: 12 cards, 5 wide).
- `/wrap` has a private height and weight toggle, off by default, held in memory only.
- Site re-theme: night `#201c62`, iron panels, bone text, gold accent and focus rings, Big
  Shoulders for display. The lime accent and the reference kit's ink and cream are gone.

### Gate results (production build, `next start`)

Lighthouse 13, mobile emulation:

| Page | Performance | Accessibility | Best Practices | CLS | LCP |
|---|---|---|---|---|---|
| `/` | 99 | 100 | 100 | 0 | 2.2 s |
| `/demo` | 100 | 100 | 100 | 0.007 | 1.3 s |

`npm run ux:capture` wrote 32 screenshots into `renders/site/` (landing, progress, three viewer
cards and the end screen for each persona, the denied-access state and a card that fails to
load, at 390x844 and 1440x900). No control under 44 x 44 px, the progress bars match each
persona's deck, and the only console errors are the deliberate 500s of the failed-card test.

Self-critique, the three weakest things found in the screenshots, and what changed:

1. The end screen's secondary buttons and caption box were the same colour as its panel, so
   "Share summary", "Replay" and the caption field had no visible edge. The end screen now sits
   on plum, and the controls on iron.
2. At 1440x900 the denied-access notice pushed "See a demo" below the fold. The desktop
   headline is smaller, so the whole landing fits with the notice.
3. The progress screen did not show the body-measurement request at all, and its skeleton card
   was small. It now has a fifth row ("1 record, done" or "none on file, done") and a larger
   skeleton on desktop.

Also found on the way: the image optimiser served cached copies of the retired landing cards
until `.next/cache/images` was cleared, and `next start` refuses the fake-server overrides in
`.env.local` by design, so the gate ran with those two variables blanked for the process only.

## 2026-12-07, last fix round

- Vitals: the demo generator drew every persona's SpO2 and skin temperature around the same
  fixed centre (95 to 98 percent, 33.2 C), so steady and grinder printed the same averages. The
  stats read the right fields. Each persona now has its own centre, and
  `consistency.test.ts` fails if two personas with a vitals card print the same values.
- Repeats: the say-once rule compared digits, so "67 ms average HRV" was dropped from steady's
  summary for sharing digits with "67%". It now compares stats, a number with its unit
  (`statTokens`, `sameStat`); a bare number still clashes with any unit. The summary grid is
  back to six stats, with a test.
- Proportion strips (favourite, load, nights) are 24 px everywhere (`STRIP_H`) and are left out
  of the grow rule. Their height comes from a dry run of the chart; ledger rows spread into the
  freed height. `verify:layout` fails on a strip segment taller than 24 px.
- Strip labels: a label that does not fit its segment goes to the nearest free spot on a lower
  row with a leader line, keeping clear of other labels and leaders; a row set out of segment
  order is packed again so leaders never cross. A label is never dropped (the chart throws).
- hrv: the chart takes 560 px in the poster, so the heart art is about half its old height.
- heart: a single stat under the dial sits centred.
- sleepneed: step labels end at their own bar's right edge; the step connectors and the "what
  you slept" line break around any label they would cross.
- recovery: cells grow up to four times their width, so the grid fills the space above the
  stats.

## 2026-12-07, final round

- The site and the renderer: the source already drew the 17-card deck on /, /demo and /wrap.
  The eleven-card site came from stale build output: `.next/dev` still held dev-server chunks
  from 2026-12-05 with the old landing copy and viewer, and a dev server started on that cache
  can serve them. `.next` was deleted and the site rebuilt from source.
- Why the old site said 206 workouts and 18.7 strain while the cards say 249 sessions and 17.4:
  the committed generator made 207 raw workouts for steady (206 inside the window), before this
  pass added strength trainer, functional fitness, meditation and sauna sessions. The current
  generator makes 260; the training cards leave out meditation and sauna, so 249. And 18.7 was a
  different stat: the highest whole-day strain (friday, mar 6), not the hardest single session
  (17.4, cycling on jul 13).
- The old stats are gone: `workouts`, `zones`, `persona`, `comparisons` and `summary` in
  `computeWrap` and the schema, `src/config/persona.ts` and `src/config/comparisons.ts`, and
  their tests. `site-parity.test.ts` runs each persona through the site's own pipeline (paged
  reads, then `buildWrap`) and checks that the stats, the deck, every card's text and the
  caption equal the renderer's. The caption draft is the summary card's headline, so it uses
  the same numbers; it is checked against every banned list.
- Viewer: the arrow keys had two listeners (the window and the viewer), so with focus inside the
  viewer one key press moved two cards. One listener now. The paused state is a pill in the
  controls row, under the card.
- Charts stay inside the side margins: the bleed layout's chart (week, recovery, vitals) no
  longer runs edge to edge, the vitals svg is drawn between the margins, and `verify:layout`
  fails on any chart mark outside them. Month letters sit at the first column of their month,
  so J and F no longer crowd and D is not dropped.
- sleep at X and OG: one bar per week, each at most 70 percent of its slot, so the weeks stay
  apart.
- vitals: the scale fits the year's own range (at least 0.6 points of SpO2 or 0.3 C), so the line
  fills the chart and the band under the legend closes; the art is unchanged.
- `npm run ux:capture` now takes the 390x844 set: landing, card 01, the middle card and the end
  screen for each persona, the sign-in error and the card-load error. It fails on retired copy,
  a wrong card count, the wrong middle card, a paused pill on the card or a small target.

## 2026-12-07, small round

- Month letters: the charts record each letter with the x range of its own month's columns, and
  `verify:layout` fails on a letter that is off them. Sparse's wide recovery card passes.
- "most of it" is said only when the part is over half (`leadPhrase`); otherwise the biggest part
  is named with its share ("Z2 the biggest at 24%"). The caption says "more running than anything
  else" unless the favourite is over half of the sessions.
- Shown sums: the hardest card's "in Z4 and Z5" and the zones hero are the sums of the zone labels
  as printed. "out of 21" is a scale, not a stat, so it no longer blocks a 21.
- Nap relief: the stats read WHOOP's `need_from_recent_nap` field correctly; the demo generator
  gave every persona the same nap length (18 to 68 min) and the same relief (half the nap). Each
  persona now has its own (steady 37 min, grinder 19, sparse 14 after a nap), with the random
  stream unchanged. The sleep-need axis now starts under what was slept, so sparse's "what you
  slept" line is drawn.
- Load: "sessions a week" divides by calendar weeks from the first day with data (sparse: 62 over
  jun 12 to dec 5, 2.5), not by days with records. Walking is in the "run" group; a group with
  one sport is now named after it ("walking"), and a mixed one "on foot".
- README rewritten for the public repo; `.env.example` carries the variable notes. The cards in
  `docs/readme/` are steady's, rendered with the footer host wrap.naz3eh.com.

## Production card routes return 500

Every dynamic route on the live site returned the Next.js 500 page (`x-matched-path: /500`), while
the prerendered pages (`/`, `/demo`) served. The same shape is reproduced locally by starting the
production build with a `WHOOP_API_BASE` that is not the official host: the instrumentation hook
throws `WHOOP_API_BASE is set to a non-WHOOP host in production. Remove it.`, and Next fails every
request that needs the server, demo cards included. With the overrides unset, the same build serves
every card, so the deployment's environment most likely holds one of the two overrides.

- The guard no longer throws at startup. A refused override turns sign-in off (`oauthConfig`
  returns null), is logged once, and `resolveBases` still refuses to call the host. Demo cards need
  no session or configuration and render either way.
- The demo branch of the card route catches render errors and answers a JSON 500, like the POST
  branch.
- `tint.ts` marks its art read with `turbopackIgnore`; it had traced the whole project into the
  card function (596 files, now 259). The art and fonts stay traced by `outputFileTracingIncludes`.
- The landing cards are `unoptimized`, and the `images.localPatterns` allow-list is gone.
- `npm run test:prod` builds with production's variables only, starts the server and checks 88 demo
  card requests (every card and size for each persona, 404 for cards outside a deck), the pages, and
  a second start with a refused override.
