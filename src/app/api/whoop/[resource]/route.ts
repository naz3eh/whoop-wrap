import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readSession } from "@/lib/auth/session";
import { oauthConfig } from "@/lib/env";
import { fetchPage, WhoopError } from "@/lib/whoop/client";
import { RateLimitedError } from "@/lib/whoop/queue";
import { ResourceSchema } from "@/lib/whoop/schemas";

// Up to 300 s, the Vercel Hobby maximum (docs read 2026-12-05), so 429 backoff fits in one call.
export const maxDuration = 300;

const NO_STORE = { "Cache-Control": "no-store" };
const NextTokenSchema = z.string().min(1).max(1024).regex(/^[\x21-\x7e]+$/).optional();

const fail = (error: string, status: number, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });

/** One page of one collection. The server sets limit and start; the browser passes only the resource and nextToken. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/whoop/[resource]">) {
  const resource = ResourceSchema.safeParse((await ctx.params).resource);
  if (!resource.success) return fail("unknown_resource", 404);
  const token = NextTokenSchema.safeParse(request.nextUrl.searchParams.get("nextToken") ?? undefined);
  if (!token.success) return fail("bad_request", 400);

  const cfg = oauthConfig();
  if (!cfg) return fail("not_configured", 503);
  const session = await readSession(cfg);
  if (!session) return fail("session_expired", 401);

  try {
    const page = await fetchPage(resource.data, session.accessToken, token.data);
    return NextResponse.json({ records: page.records, next_token: page.next_token ?? null }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof RateLimitedError) return fail("rate_limited", 429, { retryAfterSeconds: e.retryAfterSeconds });
    if (e instanceof WhoopError && e.kind === "unauthorized") return fail("session_expired", 401);
    return fail("whoop_unavailable", 502);
  }
}
