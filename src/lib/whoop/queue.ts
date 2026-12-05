import PQueue from "p-queue";
import { log } from "@/lib/logger";

// Every WHOOP call (token, profile, collections, revoke) goes through one module-level queue:
// 4 at a time and at most 90 starts a minute, under WHOOP's default 100 a minute.
// The queue lives in one server instance; separate serverless instances do not share it.

export const QUEUE_OPTIONS = { concurrency: 4, interval: 60_000, intervalCap: 90 } as const;
export const MAX_ATTEMPTS = 6;
export const BACKOFF_CAP_MS = 30_000;
export const LOW_REMAINING = 5;
/** Longest single wait inside one request. Longer waits go back to the browser as rate_limited. */
export const MAX_WAIT_MS = 30_000;

export class RateLimitedError extends Error {
  constructor(public retryAfterSeconds: number) {
    super("rate_limited");
  }
}

export interface QueueDeps {
  queue: PQueue;
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  random: () => number;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function createQueue(): PQueue {
  return new PQueue({ ...QUEUE_OPTIONS });
}

const defaults: QueueDeps = { queue: createQueue(), fetch: (...a) => fetch(...a), sleep, random: Math.random };

function seconds(h: string | null): number | null {
  if (h === null) return null;
  const n = Number(h.trim());
  if (Number.isFinite(n) && n >= 0) return n;
  const date = Date.parse(h); // Retry-After may be an HTTP date
  return Number.isFinite(date) ? Math.max(0, (date - Date.now()) / 1000) : null;
}

/** Backoff for attempt n (1-based): 1 s, 2 s, 4 s ... capped at 30 s. */
export function backoffMs(attempt: number): number {
  return Math.min(BACKOFF_CAP_MS, 1000 * 2 ** (attempt - 1));
}

/** How long to wait after a 429: the larger of the headers and the backoff, plus up to 250 ms of jitter. */
export function waitAfter429(res: Pick<Response, "headers">, attempt: number, random: () => number): number {
  const reset = seconds(res.headers.get("x-ratelimit-reset")) ?? 0;
  const retryAfter = seconds(res.headers.get("retry-after")) ?? 0;
  return Math.max(reset * 1000, retryAfter * 1000, backoffMs(attempt)) + Math.floor(random() * 250);
}

let pausedUntil = 0;

function pauseFor(q: PQueue, ms: number, s: QueueDeps["sleep"]) {
  const until = Date.now() + ms;
  if (until <= pausedUntil) return;
  pausedUntil = until;
  q.pause();
  void s(ms).then(() => {
    if (Date.now() >= pausedUntil - 5) {
      pausedUntil = 0;
      q.start();
    }
  });
}

/**
 * Sends one WHOOP request through the queue. 429s pause the whole queue and retry, up to six
 * attempts. When few requests are left in the window, the next dispatch waits for the reset.
 */
export async function queuedFetch(endpoint: string, url: string, init: RequestInit, deps: Partial<QueueDeps> = {}): Promise<Response> {
  const d = { ...defaults, ...deps };
  for (let attempt = 1; ; attempt++) {
    const res = (await d.queue.add(() => d.fetch(url, { ...init, cache: "no-store" }))) as Response;
    const remaining = seconds(res.headers.get("x-ratelimit-remaining"));
    const reset = seconds(res.headers.get("x-ratelimit-reset"));
    log({ event: "whoop", endpoint, status: res.status, attempt, ...(remaining !== null ? { remaining } : {}) });

    if (res.status !== 429) {
      if (remaining !== null && remaining <= LOW_REMAINING && reset !== null && reset > 0) {
        pauseFor(d.queue, Math.min(reset * 1000, MAX_WAIT_MS * 2), d.sleep);
      }
      return res;
    }

    const wait = waitAfter429(res, attempt, d.random);
    await res.arrayBuffer().catch(() => undefined);
    if (attempt >= MAX_ATTEMPTS || wait > MAX_WAIT_MS) {
      throw new RateLimitedError(Math.ceil(wait / 1000));
    }
    log({ event: "backoff", endpoint, attempt, waitMs: wait });
    d.queue.pause();
    await d.sleep(wait);
    d.queue.start();
  }
}
