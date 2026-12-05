import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { isProduction, type OAuthConfig } from "@/lib/env";

export const SESSION_COOKIE = "yw_session";
export const STATE_COOKIE = "yw_oauth";
export const STATE_MAX_AGE = 600;

/** Everything the server keeps about a person, and only for as long as the access token lives. */
export interface SessionData {
  accessToken: string;
  /** Epoch milliseconds. */
  expiresAt: number;
  firstName: string;
}

/** `ttl` and the cookie's maxAge are both the token lifetime, never longer. */
export function sessionOptions(cfg: OAuthConfig, ttlSeconds = 3600): SessionOptions {
  return {
    password: cfg.sessionSecret,
    cookieName: SESSION_COOKIE,
    ttl: ttlSeconds,
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: isProduction(), path: "/", maxAge: ttlSeconds },
  };
}

export async function getSession(cfg: OAuthConfig, ttlSeconds?: number) {
  return getIronSession<SessionData>(await cookies(), sessionOptions(cfg, ttlSeconds));
}

/** A live session, or null when there is none or the token has expired. */
export async function readSession(cfg: OAuthConfig): Promise<SessionData | null> {
  const s = await getSession(cfg);
  if (!s.accessToken || !s.expiresAt || s.expiresAt <= Date.now()) return null;
  return { accessToken: s.accessToken, expiresAt: s.expiresAt, firstName: s.firstName ?? "" };
}
