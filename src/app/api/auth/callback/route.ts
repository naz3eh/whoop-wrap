import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getSession, STATE_COOKIE } from "@/lib/auth/session";
import { statesMatch } from "@/lib/auth/state";
import { oauthConfig } from "@/lib/env";
import { log } from "@/lib/logger";
import { exchangeCode, getProfile } from "@/lib/whoop/client";

function back(request: NextRequest, path: string) {
  const res = NextResponse.redirect(new URL(path, request.url), 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function GET(request: NextRequest) {
  const cfg = oauthConfig();
  if (!cfg) return back(request, "/?error=config");
  const q = request.nextUrl.searchParams;
  const jar = await cookies();
  const expected = jar.get(STATE_COOKIE)?.value;
  jar.delete({ name: STATE_COOKIE, path: "/api/auth" });

  // Consent denied or any other OAuth error: no WHOOP text is echoed back.
  if (q.has("error")) return back(request, "/?error=denied");
  const code = q.get("code");
  if (!statesMatch(q.get("state"), expected) || !code || code.length > 2048) return back(request, "/?error=state");

  try {
    const { accessToken, expiresIn } = await exchangeCode(cfg, code);
    const firstName = await getProfile(accessToken);
    const session = await getSession(cfg, expiresIn);
    session.accessToken = accessToken;
    session.expiresAt = Date.now() + expiresIn * 1000;
    session.firstName = firstName;
    await session.save();
    return back(request, "/wrap");
  } catch (e) {
    log({ event: "callback_failed", status: e instanceof Error && "status" in e ? Number(e.status) : 0 });
    return back(request, "/?error=failed");
  }
}
