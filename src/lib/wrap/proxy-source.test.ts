import { describe, expect, it, vi } from "vitest";
import { proxyPageSource, SessionExpiredError, UnavailableError } from "./proxy-source";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe("proxy page source", () => {
  it("waits out rate_limited and retries the same page", async () => {
    const replies = [json(429, { error: "rate_limited", retryAfterSeconds: 4 }), json(200, { records: [], next_token: null })];
    const f = vi.fn(async (url: string) => (void url, replies.shift()!));
    const waits: number[] = [];
    const src = proxyPageSource({ fetch: f as unknown as typeof fetch, sleep: async (ms) => void waits.push(ms), onWait: () => {} });
    const page = await src("cycle", "a b");
    expect(page.records).toEqual([]);
    expect(waits).toEqual([4000]);
    expect(f.mock.calls[0][0]).toBe("/api/whoop/cycle?nextToken=a%20b");
  });
  it("throws session expired on 401", async () => {
    const src = proxyPageSource({ fetch: (async () => json(401, { error: "session_expired" })) as unknown as typeof fetch, sleep: async () => {} });
    await expect(src("sleep")).rejects.toBeInstanceOf(SessionExpiredError);
  });
  it("gives up after three upstream failures", async () => {
    const f = vi.fn(async () => json(502, { error: "whoop_unavailable" }));
    const src = proxyPageSource({ fetch: f as unknown as typeof fetch, sleep: async () => {} });
    await expect(src("workout")).rejects.toBeInstanceOf(UnavailableError);
    expect(f).toHaveBeenCalledTimes(3);
  });
});

describe("abort", () => {
  it("stops before sending once aborted", async () => {
    const c = new AbortController();
    c.abort();
    const f = vi.fn();
    const src = proxyPageSource({ fetch: f as unknown as typeof fetch, signal: c.signal });
    await expect(src("cycle")).rejects.toThrow("aborted");
    expect(f).not.toHaveBeenCalled();
  });
});
