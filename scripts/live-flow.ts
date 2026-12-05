import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

// End-to-end check of the live flow against the fake WHOOP server (npm run fake-whoop) and a
// dev server whose .env.local points WHOOP_API_BASE and WHOOP_OAUTH_BASE at it.
// Prints cookie names and flags only, never values.

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function main() {
  await mkdir("renders/site", { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const statuses: Record<string, number> = {};
  page.on("response", (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/api/whoop/")) statuses[r.status()] = (statuses[r.status()] ?? 0) + 1;
  });
  const t0 = Date.now();

  await page.goto(`${BASE}/`);
  await page.getByRole("link", { name: "Sign in with WHOOP" }).click();
  await page.waitForURL(`${BASE}/wrap`);
  console.log("signed in, on /wrap");
  const cookies = await ctx.cookies(BASE);
  for (const c of cookies) {
    const left = c.expires > 0 ? Math.round(c.expires - Date.now() / 1000) : -1;
    console.log(`cookie ${c.name} httpOnly=${c.httpOnly} sameSite=${c.sameSite} secure=${c.secure} expiresIn=${left}s`);
  }
  await page.getByRole("heading", { name: "building your year" }).waitFor({ timeout: 10_000 }).catch(() => undefined);
  await page.screenshot({ path: "renders/site/390x844-09-live-progress.png" });

  await page.locator(".story-frame img").first().waitFor({ timeout: 240_000 });
  console.log(`viewer ready after ${Math.round((Date.now() - t0) / 1000)} s; proxy statuses ${JSON.stringify(statuses)}`);
  const stored = await page.evaluate(() => Object.keys(sessionStorage));
  console.log(`sessionStorage keys: ${stored.join(", ")}`);
  const local = await page.evaluate(() => Object.keys(localStorage).length);
  console.log(`localStorage keys: ${local}`);

  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download card 1" }).click()]);
  console.log(`downloaded ${dl.suggestedFilename()}`);

  await page.getByRole("button", { name: "Disconnect" }).click();
  await page.waitForURL(/\/\?status=/);
  console.log(`after disconnect: ${new URL(page.url()).search}`);
  const after = await ctx.cookies(BASE);
  console.log(`cookies left: ${after.map((c) => c.name).join(", ") || "none"}`);
  console.log(`sessionStorage keys left: ${(await page.evaluate(() => Object.keys(sessionStorage))).length}`);
  await page.screenshot({ path: "renders/site/390x844-10-disconnected.png" });

  await page.goto(`${BASE}/wrap`);
  await page.getByRole("heading", { name: "your WHOOP session ended" }).waitFor();
  console.log("/wrap after disconnect shows the session-ended screen");
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
