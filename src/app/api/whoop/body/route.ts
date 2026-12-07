import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/session";
import { oauthConfig } from "@/lib/env";
import { getBody, WhoopError } from "@/lib/whoop/client";
import { RateLimitedError } from "@/lib/whoop/queue";

export const maxDuration = 300;

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status: number, extra: Record<string, unknown> = {}) => NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });

/**
 * The person's body measurement, passed through once and never stored. `{ body: null }` when
 * WHOOP has none. Height and weight reach the browser only for a private view on /wrap; the
 * stats keep the max heart rate alone.
 */
export async function GET() {
  const cfg = oauthConfig();
  if (!cfg) return fail("not_configured", 503);
  const session = await readSession(cfg);
  if (!session) return fail("session_expired", 401);
  try {
    return NextResponse.json({ body: await getBody(session.accessToken) }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof RateLimitedError) return fail("rate_limited", 429, { retryAfterSeconds: e.retryAfterSeconds });
    if (e instanceof WhoopError && e.kind === "unauthorized") return fail("session_expired", 401);
    return fail("whoop_unavailable", 502);
  }
}
