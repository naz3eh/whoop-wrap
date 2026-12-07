// Server-side configuration. The two base overrides exist only for the fake WHOOP server. In
// production an override that does not name the official host turns sign-in off (oauthConfig
// returns null) and the WHOOP client refuses to call it; the rest of the site, the demo and its
// cards keep working. It never takes the whole server down.

export const OFFICIAL_API_BASE = "https://api.prod.whoop.com/developer";
export const OFFICIAL_OAUTH_BASE = "https://api.prod.whoop.com/oauth/oauth2";
const OFFICIAL_HOST = "api.prod.whoop.com";

type Env = Record<string, string | undefined>;

export class ConfigError extends Error {}

function officialHost(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.host === OFFICIAL_HOST;
  } catch {
    return false;
  }
}

/** The name of a base override that production refuses, or null when both are fine. */
export function refusedOverride(env: Env = process.env): "WHOOP_API_BASE" | "WHOOP_OAUTH_BASE" | null {
  if (env.NODE_ENV !== "production") return null;
  for (const name of ["WHOOP_API_BASE", "WHOOP_OAUTH_BASE"] as const) {
    const v = env[name]?.trim();
    if (v && !officialHost(v)) return name;
  }
  return null;
}

/** Resolves the API and OAuth bases. Throws in production when an override points elsewhere. */
export function resolveBases(env: Env = process.env): { apiBase: string; oauthBase: string } {
  const prod = env.NODE_ENV === "production";
  const pick = (name: "WHOOP_API_BASE" | "WHOOP_OAUTH_BASE", fallback: string) => {
    const v = env[name]?.trim();
    if (!v) return fallback;
    if (prod && !officialHost(v)) throw new ConfigError(`${name} is set to a non-WHOOP host in production. Remove it.`);
    return v.replace(/\/+$/, "");
  };
  return { apiBase: pick("WHOOP_API_BASE", OFFICIAL_API_BASE), oauthBase: pick("WHOOP_OAUTH_BASE", OFFICIAL_OAUTH_BASE) };
}

export interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  sessionSecret: string;
}

/**
 * The OAuth settings, or null when any is missing or a base override is refused in production
 * (the site then works in demo mode only).
 */
export function oauthConfig(env: Env = process.env): OAuthConfig | null {
  if (refusedOverride(env)) return null;
  const clientId = env.WHOOP_CLIENT_ID?.trim();
  const clientSecret = env.WHOOP_CLIENT_SECRET?.trim();
  const redirectUri = env.WHOOP_REDIRECT_URI?.trim();
  const sessionSecret = env.SESSION_SECRET?.trim();
  if (!clientId || !clientSecret || !redirectUri || !sessionSecret || sessionSecret.length < 32) return null;
  return { clientId, clientSecret, redirectUri, sessionSecret };
}

export function isProduction(env: Env = process.env): boolean {
  return env.NODE_ENV === "production";
}
