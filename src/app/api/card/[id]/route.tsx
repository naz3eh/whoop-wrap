import type { NextRequest } from "next/server";
import { z } from "zod";
import { isWideCard } from "@/cards/deck/meta";
import { CardUnavailableError, isBuiltDeckCard, renderDeckImage, type CardSize } from "@/cards/deck/render";
import type { DeckId } from "@/lib/copy/deck";
import { demoStats, isDemoPersona } from "@/lib/demo/stats";
import { log } from "@/lib/logger";
import { WrapStatsSchema, type WrapStats } from "@/lib/stats/schema";

// Hobby plan maximum is 300 s (Vercel docs, read 2026-12-05). A card renders in well under a
// second; 60 s leaves room for a cold start.
export const maxDuration = 60;

const MAX_BODY = 256 * 1024;
const SizeSchema = z.enum(["story", "x", "og"]);

function host(req: NextRequest): string {
  return process.env.NEXT_PUBLIC_SITE_HOST || req.nextUrl.host;
}

function bad(status: number, error: string) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

interface Target {
  id: DeckId;
  size: CardSize;
}

/** Every deck card exists at the story size; six of them also at the X and OG sizes. */
function parseTarget(id: string, req: NextRequest): Target | null {
  const size = SizeSchema.safeParse(req.nextUrl.searchParams.get("size") ?? "story");
  if (!size.success || !isBuiltDeckCard(id)) return null;
  if (size.data !== "story" && !isWideCard(id)) return null;
  return { id, size: size.data };
}

async function render(target: Target, stats: WrapStats, opts: { host: string; headers: Record<string, string> }) {
  try {
    return await renderDeckImage(target.id, stats, { ...opts, size: target.size });
  } catch (e) {
    // A card the person's data cannot support (the deck skips it) is a 404, not an error.
    if (e instanceof CardUnavailableError) return bad(404, "card_unavailable");
    throw e;
  }
}

/** Demo cards: `?demo=steady|grinder|sparse`. Fixed data, so they cache for a long time. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/card/[id]">) {
  const { id } = await ctx.params;
  const target = parseTarget(id, req);
  if (!target) return bad(404, "unknown_card");
  const persona = req.nextUrl.searchParams.get("demo");
  if (!isDemoPersona(persona)) return bad(400, "demo_required");
  // Demo cards need no session, cookie or WHOOP configuration.
  try {
    return await render(target, demoStats(persona), {
      host: host(req),
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" },
    });
  } catch {
    log({ event: "card_render_failed", endpoint: "card_demo", status: 500 });
    return bad(500, "render_failed");
  }
}

/** A person's own cards: the body is their WrapStats. Rendered and discarded, never stored. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/card/[id]">) {
  const { id } = await ctx.params;
  const target = parseTarget(id, req);
  if (!target) return bad(404, "unknown_card");
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY) return bad(413, "too_large");
  const text = await req.text();
  if (text.length > MAX_BODY) return bad(413, "too_large");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return bad(400, "invalid_json");
  }
  const parsed = WrapStatsSchema.safeParse(json);
  if (!parsed.success) return bad(400, "invalid_stats");
  try {
    return await render(target, parsed.data, { host: host(req), headers: { "Cache-Control": "no-store" } });
  } catch {
    log({ event: "card_render_failed", endpoint: "card", status: 500 });
    return bad(500, "render_failed");
  }
}
