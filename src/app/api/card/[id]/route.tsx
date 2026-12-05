import type { NextRequest } from "next/server";
import { z } from "zod";
import { isCardId, renderCard, sizeAllowed } from "@/cards/render";
import type { CardSize } from "@/cards/sizes";
import { demoStats, isDemoPersona } from "@/lib/demo/stats";
import { log } from "@/lib/logger";
import { WrapStatsSchema } from "@/lib/stats/schema";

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

function parseTarget(id: string, req: NextRequest) {
  const size = SizeSchema.safeParse(req.nextUrl.searchParams.get("size") ?? "story");
  if (!isCardId(id) || !size.success || !sizeAllowed(id, size.data)) return null;
  return { id, size: size.data as CardSize };
}

/** Demo cards: `?demo=steady|grinder|sparse`. Fixed data, so they cache for a long time. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/card/[id]">) {
  const { id } = await ctx.params;
  const target = parseTarget(id, req);
  if (!target) return bad(404, "unknown_card");
  const persona = req.nextUrl.searchParams.get("demo");
  if (!isDemoPersona(persona)) return bad(400, "demo_required");
  return renderCard(target.id, target.size, demoStats(persona), {
    host: host(req),
    headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" },
  });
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
    return await renderCard(target.id, target.size, parsed.data, { host: host(req), headers: { "Cache-Control": "no-store" } });
  } catch {
    log({ event: "card_render_failed", endpoint: "card", status: 500 });
    return bad(500, "render_failed");
  }
}
