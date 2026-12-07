import { mkdir } from "node:fs/promises";
import { chromium, type Page } from "@playwright/test";
import { buildDeck, DECK_COPY } from "../src/lib/copy/deck";
import { DEMO_PERSONAS } from "../src/lib/demo/generate";
import { demoStats } from "../src/lib/demo/stats";

// Site screenshots at a phone size (390x844) into renders/site/: the landing page; for each demo
// persona the viewer on card 01, on the middle card of its deck, and the end screen; then the
// sign-in error and a card that fails to load. Also checks that the site shows the deck the
// renderer draws (card count, card ids, no copy from the retired deck), that the paused state
// sits off the card, and that every control is at least 44 x 44 px.
// Run against a server: BASE_URL (default http://localhost:3000). Browsers live in
// node_modules (PLAYWRIGHT_BROWSERS_PATH=0).

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const VP = { name: "390x844", width: 390, height: 844 };
/** Copy of the retired eleven-card deck. None of it may appear on the site. */
const RETIRED = [/eleven/i, /metronome/i, /night owl/i, /weekend warrior/i, /comeback kid/i, /recovery machine/i, /fresh start/i];

async function shot(page: Page, name: string) {
  const path = `renders/site/${VP.name}-${name}.png`;
  await page.screenshot({ path });
  console.log(path);
}

async function main() {
  await mkdir("renders/site", { recursive: true });
  const browser = await chromium.launch();
  const problems: string[] = [];
  const ctx = await browser.newContext({ viewport: { width: VP.width, height: VP.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "no-preference" });
  const page = await ctx.newPage();
  // A failed card request is the point of the last screenshot; anything else is a problem.
  let expectCardErrors = false;
  page.on("console", (m) => m.type() === "error" && !(expectCardErrors && /500/.test(m.text())) && problems.push(`console: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  const noRetiredCopy = async (where: string) => {
    const text = await page.locator("body").innerText();
    for (const r of RETIRED) if (r.test(text)) problems.push(`${where}: retired deck copy ${r}`);
  };

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await shot(page, "01-landing");
  await noRetiredCopy("landing");
  const landingCards = await page.locator("main img").evaluateAll((els) => els.map((e) => (e as HTMLImageElement).currentSrc || (e as HTMLImageElement).src));
  for (const id of ["favourite", "summary", "hardest"]) if (!landingCards.some((u) => decodeURIComponent(u).includes(`/api/card/${id}`))) problems.push(`landing: no ${id} card from the deck`);
  const button = await page.getByRole("link", { name: "Sign in with WHOOP" }).boundingBox();
  if (!button || button.y + button.height > VP.height) problems.push("landing: sign-in button below the fold");

  for (const persona of DEMO_PERSONAS) {
    const deck = buildDeck(demoStats(persona));
    const mid = Math.ceil(deck.length / 2);
    await page.goto(`${BASE}/demo?p=${persona}`);
    await page.locator(".story-frame img").first().waitFor({ timeout: 30_000 });
    const bars = await page.locator(".story-frame > div[aria-hidden] > div").count();
    if (bars !== deck.length) problems.push(`${persona}: ${bars} progress bars, the deck has ${deck.length}`);
    await page.getByRole("button", { name: "Pause" }).click();
    await page.waitForTimeout(300);
    // The paused pill is in the controls, not on the card.
    const frame = await page.locator(".story-frame").boundingBox();
    const pill = await page.getByText("Paused", { exact: true }).boundingBox();
    if (!pill) problems.push(`${persona}: no visible paused state`);
    else if (frame && pill.y < frame.y + frame.height) problems.push(`${persona}: the paused pill overlaps the card`);
    await shot(page, `02-${persona}-card-01`);
    await noRetiredCopy(`${persona} viewer`);

    for (let i = 1; i < mid; i++) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(60);
    }
    await page.locator(".story-frame img").first().waitFor();
    // One key press moves one card: the middle card is the deck's own card at that place.
    const alt = await page.locator(".story-frame img").first().getAttribute("alt");
    const want = DECK_COPY[deck[mid - 1].id](demoStats(persona)).alt;
    if (alt !== want) problems.push(`${persona}: expected card ${mid} (${deck[mid - 1].id}), the viewer shows "${alt}"`);
    await page.waitForTimeout(500);
    await shot(page, `03-${persona}-card-${String(mid).padStart(2, "0")}-${deck[mid - 1].id}`);

    const end = page.getByRole("heading", { name: "that's the lot." });
    for (let i = 0; i < deck.length && !(await end.isVisible()); i++) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(60);
    }
    await end.waitFor();
    await page.waitForTimeout(300);
    await shot(page, `04-${persona}-end`);
    await noRetiredCopy(`${persona} end screen`);
    const caption = await page.locator("textarea").inputValue();
    if (!caption.startsWith("my 2026, wrapped: ")) problems.push(`${persona}: caption draft "${caption}"`);

    for (const el of await page.locator("button:visible, a:visible").all()) {
      const b = await el.boundingBox();
      if (b && (b.width < 44 || b.height < 44)) problems.push(`${persona}: small target ${(await el.innerText()).slice(0, 30) || (await el.getAttribute("aria-label"))} ${Math.round(b.width)}x${Math.round(b.height)}`);
    }
  }

  // The sign-in error: WHOOP sent the person back without access.
  await page.goto(`${BASE}/?error=denied`, { waitUntil: "networkidle" });
  await shot(page, "05-error-signin");

  // A card that fails to load shows its own error with a retry button.
  expectCardErrors = true;
  await page.route("**/api/card/**", (r) => r.fulfill({ status: 500, body: "{}" }));
  await page.goto(`${BASE}/demo`);
  await page.getByText("This card did not load").waitFor({ timeout: 30_000 });
  await shot(page, "06-error-card");
  await page.unroute("**/api/card/**");

  await ctx.close();
  await browser.close();
  if (problems.length) {
    console.log("problems:");
    for (const p of [...new Set(problems)]) console.log(`  ${p}`);
    process.exit(1);
  }
  console.log("no problems");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
