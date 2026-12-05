import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getSession, SESSION_COOKIE, STATE_COOKIE } from "@/lib/auth/session";
import { oauthConfig } from "@/lib/env";
import { log } from "@/lib/logger";
import { revoke } from "@/lib/whoop/client";

const NO_STORE = { "Cache-Control": "no-store" };

function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Revokes access at WHOOP, then clears both cookies. Always clears, and reports whether WHOOP confirmed. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "bad_origin" }, { status: 403, headers: NO_STORE });
  const cfg = oauthConfig();
  let revoked = false;
  if (cfg) {
    const session = await getSession(cfg);
    if (session.accessToken && session.expiresAt && session.expiresAt > Date.now()) revoked = await revoke(session.accessToken);
    session.destroy();
  }
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete({ name: STATE_COOKIE, path: "/api/auth" });
  log({ event: "logout", revoked });
  return NextResponse.json({ ok: true, revoked }, { headers: NO_STORE });
}
