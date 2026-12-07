import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { isWideCard } from "../src/cards/deck/meta";
import { buildDeck, DECK_IDS } from "../src/lib/copy/deck";
import { DEMO_PERSONAS } from "../src/lib/demo/generate";
import { demoStats } from "../src/lib/demo/stats";

// Production check: builds the site the way production runs it (NODE_ENV=production and only the
// variables production has, with placeholder values; no WHOOP_*_BASE overrides), starts it, and
// asks for every demo card:
// - every card in each persona's deck returns 200 image/png at the story size, and each wide card
//   also at the X and OG sizes;
// - a card outside a persona's deck returns 404, never 500;
// - the pages and the WHOOP proxy answer without a session (200 pages, 401 proxy).
// Then it starts the same build again with a refused base override set, and checks that the demo
// cards still render and sign-in is off: a bad override must never take the site down.
// Exits 1 on any problem. Usage: npm run test:prod

const PORT = 3330;
const BASE = `http://localhost:${PORT}`;
const PROD_ENV: Record<string, string> = {
  NODE_ENV: "production",
  WHOOP_CLIENT_ID: "placeholder-client-id",
  WHOOP_CLIENT_SECRET: "placeholder-client-secret",
  WHOOP_REDIRECT_URI: "https://wrap.example/api/auth/callback",
  SESSION_SECRET: "placeholder-session-secret-of-48-characters-long",
  NEXT_PUBLIC_SITE_URL: "https://wrap.example",
  NEXT_PUBLIC_SITE_HOST: "wrap.example",
  NEXT_PUBLIC_SUPPORT_EMAIL: "support@wrap.example",
  // Next also reads .env.local in production and fills any variable not already set. Empty
  // values here keep a developer's fake-server overrides out; the code treats empty as unset.
  WHOOP_API_BASE: "",
  WHOOP_OAUTH_BASE: "",
};

/** The process environment without anything from the developer's machine that production lacks. */
function prodEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { PATH: process.env.PATH, HOME: process.env.HOME, ...PROD_ENV, ...extra } as unknown as NodeJS.ProcessEnv;
}

async function start(extra: Record<string, string> = {}): Promise<{ child: ChildProcess; output: () => string }> {
  let out = "";
  const child = spawn("npx", ["next", "start", "-p", String(PORT)], { env: prodEnv(extra), stdio: ["ignore", "pipe", "pipe"] });
  child.stdout?.on("data", (d) => (out += d));
  child.stderr?.on("data", (d) => (out += d));
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(`${BASE}/privacy`);
      return { child, output: () => out };
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  child.kill();
  throw new Error(`next start did not answer:\n${out}`);
}

async function stop(child: ChildProcess) {
  child.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 500));
}

async function expectStatus(problems: string[], path: string, status: number, type?: string) {
  const res = await fetch(`${BASE}${path}`, { redirect: "manual" });
  const got = res.headers.get("content-type") ?? "";
  await res.arrayBuffer();
  if (res.status !== status || (type && !got.startsWith(type))) problems.push(`${path}: ${res.status} ${got}, expected ${status}${type ? ` ${type}` : ""}`);
}

async function main() {
  const problems: string[] = [];
  // Built with production's variables only (see PROD_ENV).
  const build = spawnSync("npx", ["next", "build"], { env: prodEnv(), stdio: "inherit" });
  if (build.status !== 0) throw new Error("next build failed");

  let server = await start();
  let checked = 0;
  for (const persona of DEMO_PERSONAS) {
    const deck = new Set(buildDeck(demoStats(persona)).map((d) => d.id));
    for (const id of DECK_IDS) {
      if (!deck.has(id)) {
        await expectStatus(problems, `/api/card/${id}?demo=${persona}`, 404);
        checked += 1;
        continue;
      }
      await expectStatus(problems, `/api/card/${id}?demo=${persona}`, 200, "image/png");
      checked += 1;
      if (!isWideCard(id)) continue;
      for (const size of ["x", "og"]) {
        await expectStatus(problems, `/api/card/${id}?demo=${persona}&size=${size}`, 200, "image/png");
        checked += 1;
      }
    }
  }
  for (const page of ["/", "/demo", "/privacy", "/wrap"]) await expectStatus(problems, page, 200, "text/html");
  await expectStatus(problems, "/api/whoop/cycle", 401);
  const errors = server.output().split("\n").filter((l) => /error|⨯/i.test(l));
  if (errors.length) problems.push(`server errors:\n  ${errors.join("\n  ")}`);
  await stop(server.child);

  // A refused override: the demo keeps working, sign-in turns off.
  server = await start({ WHOOP_API_BASE: "http://localhost:4100/developer" });
  for (const persona of DEMO_PERSONAS) await expectStatus(problems, `/api/card/summary?demo=${persona}`, 200, "image/png");
  await expectStatus(problems, "/", 200, "text/html");
  await expectStatus(problems, "/api/auth/login", 303);
  const login = await fetch(`${BASE}/api/auth/login`, { redirect: "manual" });
  if (!login.headers.get("location")?.includes("error=config")) problems.push(`with a refused override, sign-in redirects to ${login.headers.get("location")}`);
  await stop(server.child);

  console.log(`${checked} demo card requests checked`);
  if (problems.length) {
    console.log("problems:");
    for (const p of problems) console.log(`  ${p}`);
    process.exit(1);
  }
  console.log("no problems");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
