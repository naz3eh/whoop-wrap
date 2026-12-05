import { mkdir } from "node:fs/promises";
import { chromium, type Page } from "@playwright/test";

// UX gate screenshots: landing, demo progress, three viewer cards, the end screen and error
// states, at a phone width (390x844) and a desktop width (1440x900), into renders/site/.
// Run against a server: BASE_URL (default http://localhost:3000). Browsers live in
// node_modules (PLAYWRIGHT_BROWSERS_PATH=0).

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const VIEWPORTS = [
  { name: "390x844", width: 390, height: 844, mobile: true },
  { name: "1440x900", width: 1440, height: 900, mobile: false },
];

async function shot(page: Page, vp: string, name: string) {
  await page.screenshot({ path: `renders/site/${vp}-${name}.png` });
  console.log(`renders/site/${vp}-${name}.png`);
}

async function main() {
  await mkdir("renders/site", { recursive: true });
  const browser = await chromium.launch();
  const problems: string[] = [];
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
      reducedMotion: "no-preference",
    });
    const page = await ctx.newPage();
    page.on("console", (m) => m.type() === "error" && problems.push(`${vp.name} console: ${m.text()}`));
    page.on("pageerror", (e) => problems.push(`${vp.name} page error: ${e.message}`));

    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await shot(page, vp.name, "01-landing");
    const button = await page.getByRole("link", { name: "Sign in with WHOOP" }).boundingBox();
    if (!button || button.y + button.height > vp.height) problems.push(`${vp.name}: sign-in button below the fold`);

    await page.goto(`${BASE}/?error=denied`, { waitUntil: "networkidle" });
    await shot(page, vp.name, "07-error-denied");

    await page.goto(`${BASE}/demo`);
    await page.waitForTimeout(350);
    await shot(page, vp.name, "02-progress");

    await page.locator(".story-frame img").first().waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Pause" }).click();
    await page.waitForTimeout(300);
    await shot(page, vp.name, "03-card-01");
    for (const n of ["04-card-02", "05-card-03"]) {
      await page.keyboard.press("ArrowRight");
      await page.locator(".story-frame img").first().waitFor();
      await page.waitForTimeout(400);
      await shot(page, vp.name, n);
    }
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(60);
    }
    await page.getByRole("heading", { name: "that's the lot." }).waitFor();
    await page.waitForTimeout(300);
    await shot(page, vp.name, "06-end");

    // Tap targets: every visible control is at least 44 x 44 CSS px.
    for (const el of await page.locator("button:visible, a:visible").all()) {
      const b = await el.boundingBox();
      if (b && (b.width < 44 || b.height < 44)) problems.push(`${vp.name}: small target ${(await el.innerText()).slice(0, 30) || (await el.getAttribute("aria-label"))} ${Math.round(b.width)}x${Math.round(b.height)}`);
    }

    // A card that fails to load shows its own error with a retry button.
    await page.route("**/api/card/**", (r) => r.fulfill({ status: 500, body: "{}" }));
    await page.goto(`${BASE}/demo`);
    await page.getByText("This card did not load").waitFor({ timeout: 30_000 });
    await shot(page, vp.name, "08-error-card");
    await page.unroute("**/api/card/**");
    await ctx.close();
  }
  await browser.close();
  if (problems.length) {
    console.log("problems:");
    for (const p of [...new Set(problems)]) console.log(`  ${p}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
