import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { DEMO_PERSONAS, generateSyntheticYear, syntheticBody, type DemoPersona } from "../src/lib/demo/generate";

// A local stand-in for WHOOP's OAuth and v2 API, serving the synthetic generator's data, so the
// sign-in, fetch and viewer flow runs without real credentials. Point the app at it with
//   WHOOP_OAUTH_BASE=http://localhost:4100/oauth/oauth2
//   WHOOP_API_BASE=http://localhost:4100/developer
// Options: FAKE_PORT (4100), FAKE_PERSONA (steady | grinder | sparse), FAKE_429_EVERY (n: every
// nth API request returns 429), FAKE_EXPIRES_IN (token lifetime in seconds, 3600).

const PORT = Number(process.env.FAKE_PORT ?? 4100);
const personaEnv = process.env.FAKE_PERSONA ?? "steady";
const PERSONA: DemoPersona = (DEMO_PERSONAS as readonly string[]).includes(personaEnv) ? (personaEnv as DemoPersona) : "steady";
const EVERY_429 = Number(process.env.FAKE_429_EVERY ?? 0);
const EXPIRES_IN = Number(process.env.FAKE_EXPIRES_IN ?? 3600);
const SCOPES = new Set(["read:recovery", "read:cycles", "read:sleep", "read:workout", "read:profile", "read:body_measurement"]);

const year = generateSyntheticYear({ persona: PERSONA, asOf: new Date().toISOString() });
const cycleStart = new Map(year.cycle.map((c) => [c.id, c.start]));
const COLLECTIONS: Record<string, { records: Record<string, unknown>[]; start: (r: Record<string, unknown>) => string }> = {
  "/developer/v2/cycle": { records: year.cycle, start: (r) => String(r.start) },
  "/developer/v2/recovery": { records: year.recovery, start: (r) => cycleStart.get(r.cycle_id as number) ?? String(r.created_at) },
  "/developer/v2/activity/sleep": { records: year.sleep, start: (r) => String(r.start) },
  "/developer/v2/activity/workout": { records: year.workout, start: (r) => String(r.start) },
};

const codes = new Map<string, number>();
const tokens = new Set<string>();
let apiRequests = 0;
let windowStart = Date.now();
let windowCount = 0;

function send(res: ServerResponse, status: number, body?: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

function rateHeaders(): Record<string, string> {
  if (Date.now() - windowStart > 60_000) {
    windowStart = Date.now();
    windowCount = 0;
  }
  windowCount += 1;
  const reset = Math.max(1, Math.ceil((windowStart + 60_000 - Date.now()) / 1000));
  return {
    "X-RateLimit-Limit": "100, 100;window=60, 10000;window=86400",
    "X-RateLimit-Remaining": String(Math.max(0, 100 - windowCount)),
    "X-RateLimit-Reset": String(reset),
  };
}

async function body(req: IncomingMessage): Promise<string> {
  let s = "";
  for await (const chunk of req) s += chunk;
  return s;
}

function bearer(req: IncomingMessage): string | null {
  const h = req.headers.authorization ?? "";
  const t = h.startsWith("Bearer ") ? h.slice(7) : "";
  return tokens.has(t) ? t : null;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const path = url.pathname;
  // Log the path only, never query strings (they carry codes and states).
  console.log(`${req.method} ${path}`);

  if (req.method === "GET" && path === "/oauth/oauth2/auth") {
    const q = url.searchParams;
    const redirect = q.get("redirect_uri");
    const state = q.get("state") ?? "";
    const scopes = (q.get("scope") ?? "").split(" ");
    if (!redirect || q.get("response_type") !== "code" || !q.get("client_id")) return send(res, 400, { error: "invalid_request" });
    if (scopes.some((s) => !SCOPES.has(s))) return send(res, 400, { error: "invalid_scope" });
    if (state.length !== 8) return send(res, 400, { error: "invalid_state" });
    const back = new URL(redirect);
    if (process.env.FAKE_DENY === "1") {
      back.searchParams.set("error", "access_denied");
    } else {
      const code = randomBytes(12).toString("hex");
      codes.set(code, Date.now());
      back.searchParams.set("code", code);
    }
    back.searchParams.set("state", state);
    res.writeHead(302, { Location: back.toString() });
    return res.end();
  }

  if (req.method === "POST" && path === "/oauth/oauth2/token") {
    const form = new URLSearchParams(await body(req));
    const code = form.get("code") ?? "";
    if (form.get("grant_type") !== "authorization_code" || !form.get("client_id") || !form.get("client_secret")) return send(res, 400, { error: "invalid_client" });
    if (!codes.has(code)) return send(res, 400, { error: "invalid_grant" });
    codes.delete(code);
    const token = randomBytes(24).toString("hex");
    tokens.add(token);
    return send(res, 200, { access_token: token, expires_in: EXPIRES_IN, scope: [...SCOPES].join(" "), token_type: "bearer" });
  }

  if (!path.startsWith("/developer/")) return send(res, 404, { error: "not_found" });

  apiRequests += 1;
  const headers = rateHeaders();
  if (EVERY_429 > 0 && apiRequests % EVERY_429 === 0) {
    return send(res, 429, { error: "too_many_requests" }, { ...headers, "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": "2" });
  }
  const token = bearer(req);
  if (!token) return send(res, 401, { error: "unauthorized" }, headers);

  if (req.method === "GET" && path === "/developer/v2/user/profile/basic") {
    // Same shape as WHOOP's example; the app must keep only first_name.
    return send(res, 200, { user_id: 10001, email: "fake.person@example.invalid", first_name: year.firstName ?? "Sam", last_name: "Example" }, headers);
  }
  if (req.method === "GET" && path === "/developer/v2/user/measurement/body") {
    // The sparse persona has no body record, which tests the 404 path.
    const b = syntheticBody(PERSONA);
    if (!b) return send(res, 404, { error: "not_found" }, headers);
    return send(res, 200, { height_meter: b.heightMeter, weight_kilogram: b.weightKilogram, max_heart_rate: b.maxHeartRate }, headers);
  }
  if (req.method === "DELETE" && path === "/developer/v2/user/access") {
    tokens.delete(token);
    return send(res, 204, undefined, headers);
  }

  const col = COLLECTIONS[path];
  if (req.method === "GET" && col) {
    const q = url.searchParams;
    const limit = Math.min(25, Math.max(1, Number(q.get("limit") ?? 10)));
    const start = q.get("start") ? Date.parse(q.get("start")!) : -Infinity;
    const end = q.get("end") ? Date.parse(q.get("end")!) : Infinity;
    const all = col.records.filter((r) => {
      const t = Date.parse(col.start(r));
      return t >= start && t < end;
    });
    const offset = q.get("nextToken") ? Number(Buffer.from(q.get("nextToken")!, "base64url").toString()) : 0;
    if (!Number.isInteger(offset) || offset < 0) return send(res, 400, { error: "bad_token" }, headers);
    const records = all.slice(offset, offset + limit);
    const next = offset + limit < all.length ? Buffer.from(String(offset + limit)).toString("base64url") : undefined;
    return send(res, 200, { records, ...(next ? { next_token: next } : {}) }, headers);
  }

  return send(res, 404, { error: "not_found" }, headers);
});

server.listen(PORT, () => {
  console.log(`fake WHOOP on http://localhost:${PORT} (persona ${PERSONA}${EVERY_429 ? `, 429 every ${EVERY_429}` : ""})`);
  console.log(`WHOOP_OAUTH_BASE=http://localhost:${PORT}/oauth/oauth2`);
  console.log(`WHOOP_API_BASE=http://localhost:${PORT}/developer`);
});
