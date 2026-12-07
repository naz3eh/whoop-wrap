import { resolveBases, type OAuthConfig } from "@/lib/env";
import { wrapWindow } from "@/lib/stats/time";
import { queuedFetch, type QueueDeps } from "./queue";
import type { BodyMeasurement } from "@/lib/stats/training";
import { BodySchema, pageSchema, ProfileSchema, type Page, type Resource } from "./schemas";
import { z } from "zod";

export const SCOPES = ["read:recovery", "read:cycles", "read:sleep", "read:workout", "read:profile", "read:body_measurement"] as const;
export const PAGE_LIMIT = 25;

export const RESOURCE_PATHS: Record<Resource, string> = {
  cycle: "/v2/cycle",
  recovery: "/v2/recovery",
  sleep: "/v2/activity/sleep",
  workout: "/v2/activity/workout",
};

export type WhoopErrorKind = "unauthorized" | "upstream" | "invalid";

/** A failed WHOOP call. Carries no response body and no WHOOP text. */
export class WhoopError extends Error {
  constructor(
    public kind: WhoopErrorKind,
    public status: number,
  ) {
    super(`whoop ${kind} ${status}`);
  }
}

function check(res: Response): Response {
  if (res.status === 401) throw new WhoopError("unauthorized", 401);
  if (!res.ok) throw new WhoopError("upstream", res.status);
  return res;
}

async function json(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    throw new WhoopError("invalid", res.status);
  }
}

export function authorizeUrl(cfg: OAuthConfig, state: string): string {
  const { oauthBase } = resolveBases();
  const q = new URLSearchParams({
    response_type: "code",
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    scope: SCOPES.join(" "),
    state,
  });
  return `${oauthBase}/auth?${q.toString()}`;
}

const TokenSchema = z.looseObject({ access_token: z.string().min(1), expires_in: z.number().int().positive() });

/** Exchanges the code for an access token. client_id and client_secret go in the form body. */
export async function exchangeCode(cfg: OAuthConfig, code: string, deps?: Partial<QueueDeps>) {
  const { oauthBase } = resolveBases();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: cfg.redirectUri,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
  });
  const res = check(
    await queuedFetch("token", `${oauthBase}/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body }, deps),
  );
  const parsed = TokenSchema.safeParse(await json(res));
  if (!parsed.success) throw new WhoopError("invalid", res.status);
  return { accessToken: parsed.data.access_token, expiresIn: parsed.data.expires_in };
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Reads the profile and keeps the first name only. Email and last name are never read into a variable. */
export async function getProfile(token: string, deps?: Partial<QueueDeps>): Promise<string> {
  const { apiBase } = resolveBases();
  const res = check(await queuedFetch("profile", `${apiBase}/v2/user/profile/basic`, { headers: bearer(token) }, deps));
  const parsed = ProfileSchema.safeParse(await json(res));
  if (!parsed.success) throw new WhoopError("invalid", res.status);
  return parsed.data.first_name;
}

export const BODY_PATH = "/v2/user/measurement/body";

/**
 * The one body-measurement record, or null when WHOOP has none (404). Other failures throw, and
 * the caller carries on without it.
 */
export async function getBody(token: string, deps?: Partial<QueueDeps>): Promise<BodyMeasurement | null> {
  const { apiBase } = resolveBases();
  const res = await queuedFetch("body", `${apiBase}${BODY_PATH}`, { headers: bearer(token) }, deps);
  if (res.status === 404) {
    await res.arrayBuffer().catch(() => undefined);
    return null;
  }
  check(res);
  const parsed = BodySchema.safeParse(await json(res));
  if (!parsed.success) throw new WhoopError("invalid", res.status);
  return parsed.data;
}

/** The collection URL. start and limit are always set here; the browser never chooses them. */
export function pageUrl(resource: Resource, nextToken: string | undefined, asOf: string, apiBase = resolveBases().apiBase): string {
  const q = new URLSearchParams({ limit: String(PAGE_LIMIT), start: wrapWindow(asOf).fetchStart });
  if (nextToken) q.set("nextToken", nextToken);
  return `${apiBase}${RESOURCE_PATHS[resource]}?${q.toString()}`;
}

export async function fetchPage<R extends Resource>(resource: R, token: string, nextToken?: string, deps?: Partial<QueueDeps>): Promise<Page<R>> {
  const url = pageUrl(resource, nextToken, new Date().toISOString());
  const res = check(await queuedFetch(resource, url, { headers: bearer(token) }, deps));
  const parsed = pageSchema(resource).safeParse(await json(res));
  if (!parsed.success) throw new WhoopError("invalid", res.status);
  return parsed.data as Page<R>;
}

/** Revokes this app's access for the person. True when WHOOP confirmed it. */
export async function revoke(token: string, deps?: Partial<QueueDeps>): Promise<boolean> {
  const { apiBase } = resolveBases();
  try {
    const res = await queuedFetch("revoke", `${apiBase}/v2/user/access`, { method: "DELETE", headers: bearer(token) }, deps);
    await res.arrayBuffer().catch(() => undefined);
    return res.ok;
  } catch {
    return false;
  }
}
