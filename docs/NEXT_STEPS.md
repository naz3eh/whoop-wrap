# Next steps for Nazeeh

The site works end to end against the local fake WHOOP server. The next step needs your WHOOP
developer account, so the build stops here until you are connected.

## 1. Register the WHOOP app

1. Install Node 22 or newer.
2. Go to https://developer.whoop.com and sign in with your WHOOP account. Create a Team if asked. Create an App (new apps start on the Sandbox tier, 10 members).
3. Set the WHOOP App name to the public site name, a contact email, and a privacy policy URL (the site serves one at `/privacy`).
4. Scopes: `read:recovery`, `read:cycles`, `read:sleep`, `read:workout`, `read:profile`, `read:body_measurement`. Nothing else.
   `read:body_measurement` gives the max heart rate the heart and hardest cards measure against. Height and weight come with it; they are shown only behind the private toggle on `/wrap` (off by default) and never reach a card. If the app was registered before this scope was added, add it in the dashboard, then sign out of the site and sign in again so WHOOP asks for consent to the new scope.
5. Redirect URIs: `http://localhost:3000/api/auth/callback` for local work, and `https://{production host}/api/auth/callback` once you know the production host. Each must match `WHOOP_REDIRECT_URI` exactly. If the dashboard rejects the localhost URI, tell me; the fallback is a Vercel preview URL.
6. Copy the Client ID and Client Secret into `.env.local`. The secret never goes in git or in chat.
7. Generate the cookie secret with `openssl rand -base64 32` and put it in `.env.local` as `SESSION_SECRET`.

## 2. Point the site at real WHOOP

`.env.local` currently holds the fake-server test settings: a placeholder client id and secret
for the fake server, a freshly generated `SESSION_SECRET` (fine to keep, or replace with your
own), and the two override variables.

1. Replace `WHOOP_CLIENT_ID` and `WHOOP_CLIENT_SECRET` with your real values.
2. Keep `WHOOP_REDIRECT_URI=http://localhost:3000/api/auth/callback`.
3. Delete the `WHOOP_API_BASE` and `WHOOP_OAUTH_BASE` lines.
4. Optionally set `NEXT_PUBLIC_SUPPORT_EMAIL` so the privacy page shows a contact.

## 3. Connect

1. `npm run dev`
2. Open http://localhost:3000 and press Sign in with WHOOP.
3. Approve the consent screen. You should land on `/wrap`, see the progress screen, then your cards.

Then tell me you are connected, and include:

- whether the dashboard accepted the localhost redirect URI,
- what the dashboard shows about Sandbox members, and whether your own account counts as one of
  the 10,
- anything that looked wrong on the way.

After that I will add `npm run probe`, a development-only check that prints aggregates only
(earliest cycle year, record counts, how many cycles have `step_count`, the rate-limit headers
seen, whether a 429 happened), write `docs/api-findings.md`, and render your real cards next to
the demo ones.

## Also needed

- Nothing from you for `npm run compare:cards`: it no longer reads the reference images. It is
  a side-by-side check of our own renders across the three personas.
