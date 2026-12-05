import PQueue from "p-queue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backoffMs, MAX_ATTEMPTS, queuedFetch, RateLimitedError, waitAfter429 } from "./queue";

const ok = (headers: Record<string, string> = {}) => new Response("{}", { status: 200, headers });
const limited = (headers: Record<string, string> = {}) => new Response("{}", { status: 429, headers });

describe("backoff", () => {
  it("doubles from 1 s and caps at 30 s", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(backoffMs)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000]);
  });
  it("takes the larger of Retry-After, X-RateLimit-Reset and the backoff, plus jitter under 250 ms", () => {
    expect(waitAfter429(limited({ "Retry-After": "7" }), 1, () => 0)).toBe(7000);
    expect(waitAfter429(limited({ "X-RateLimit-Reset": "3", "Retry-After": "1" }), 1, () => 0)).toBe(3000);
    expect(waitAfter429(limited(), 3, () => 0.999)).toBe(4000 + 249);
  });
});

describe("queue", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("starts no more than intervalCap requests per interval", async () => {
    const queue = new PQueue({ concurrency: 4, interval: 60_000, intervalCap: 90 });
    let started = 0;
    const f = vi.fn(async () => {
      started += 1;
      return ok();
    });
    const all = Array.from({ length: 100 }, (_, i) => queuedFetch(`e${i}`, "http://x", {}, { queue, fetch: f as unknown as typeof fetch }));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(started).toBe(90);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(started).toBe(100);
    await Promise.all(all);
  });

  it("recovers from 429 with backoff and pauses the queue while waiting", async () => {
    const queue = new PQueue({ concurrency: 4, interval: 60_000, intervalCap: 90 });
    const responses = [limited(), limited({ "Retry-After": "3" }), ok()];
    const f = vi.fn(async () => responses.shift()!);
    const waits: number[] = [];
    const sleep = (ms: number) => {
      waits.push(ms);
      expect(queue.isPaused).toBe(true);
      return new Promise<void>((r) => setTimeout(r, ms));
    };
    const p = queuedFetch("cycle", "http://x", {}, { queue, fetch: f as unknown as typeof fetch, sleep, random: () => 0 });
    await vi.advanceTimersByTimeAsync(10_000);
    const res = await p;
    expect(res.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(3);
    expect(waits).toEqual([1000, 3000]);
    expect(queue.isPaused).toBe(false);
  });

  it("gives up after six attempts with rate_limited", async () => {
    const queue = new PQueue({ concurrency: 4 });
    const f = vi.fn(async () => limited());
    const p = queuedFetch("sleep", "http://x", {}, { queue, fetch: f as unknown as typeof fetch, sleep: () => Promise.resolve(), random: () => 0 });
    await expect(p).rejects.toBeInstanceOf(RateLimitedError);
    expect(f).toHaveBeenCalledTimes(MAX_ATTEMPTS);
  });

  it("hands a long wait back to the browser instead of sleeping", async () => {
    const queue = new PQueue({ concurrency: 4 });
    const f = vi.fn(async () => limited({ "X-RateLimit-Reset": "3600" }));
    const p = queuedFetch("workout", "http://x", {}, { queue, fetch: f as unknown as typeof fetch, sleep: () => Promise.resolve(), random: () => 0 });
    await expect(p).rejects.toMatchObject({ retryAfterSeconds: 3600 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("holds the next dispatch until reset when few requests remain", async () => {
    const queue = new PQueue({ concurrency: 4 });
    const f = vi.fn(async () => ok({ "X-RateLimit-Remaining": "3", "X-RateLimit-Reset": "10" }));
    const deps = { queue, fetch: f as unknown as typeof fetch };
    await queuedFetch("cycle", "http://x", {}, deps);
    const second = queuedFetch("cycle", "http://x", {}, deps);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(f).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(6_000);
    await second;
    expect(f).toHaveBeenCalledTimes(2);
  });
});
