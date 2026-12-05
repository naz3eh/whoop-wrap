import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { STATE_COOKIE, STATE_MAX_AGE } from "@/lib/auth/session";
import { createState } from "@/lib/auth/state";
import { isProduction, oauthConfig } from "@/lib/env";
import { authorizeUrl } from "@/lib/whoop/client";

export async function GET(request: NextRequest) {
  const cfg = oauthConfig();
  if (!cfg) return NextResponse.redirect(new URL("/?error=config", request.url), 303);
  const state = createState();
  (await cookies()).set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/api/auth",
    maxAge: STATE_MAX_AGE,
  });
  const res = NextResponse.redirect(authorizeUrl(cfg, state), 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
