import type { PageFetcher } from "@/lib/whoop/paginate";
import type { BodyMeasurement } from "@/lib/stats/training";
import type { Page, Resource } from "@/lib/whoop/schemas";

// The browser side of the live fetch: one page at a time through /api/whoop/[resource].

export class SessionExpiredError extends Error {
  constructor() {
    super("session_expired");
  }
}
export class UnavailableError extends Error {
  constructor() {
    super("whoop_unavailable");
  }
}

export interface ProxyHooks {
  /** Called before waiting out a rate limit, with the wait in seconds. */
  onWait?: (seconds: number) => void;
  onResume?: () => void;
  sleep?: (ms: number) => Promise<void>;
  fetch?: typeof fetch;
  /** Aborting stops every request and wait of this source. */
  signal?: AbortSignal;
}

export class AbortedError extends Error {
  constructor() {
    super("aborted");
  }
}

/**
 * Reads the body measurement through /api/whoop/body. Never throws: a missing record, a failed
 * request or an abort all give null, and the wrap carries on without the body-backed lines.
 */
export async function proxyBody(hooks: Pick<ProxyHooks, "fetch" | "signal"> = {}): Promise<BodyMeasurement | null> {
  const doFetch = hooks.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  try {
    const res = await doFetch("/api/whoop/body", { cache: "no-store", credentials: "same-origin", signal: hooks.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as { body?: unknown };
    const b = json.body as Partial<BodyMeasurement> | null | undefined;
    if (!b || typeof b.maxHeartRate !== "number" || typeof b.heightMeter !== "number" || typeof b.weightKilogram !== "number") return null;
    return { heightMeter: b.heightMeter, weightKilogram: b.weightKilogram, maxHeartRate: b.maxHeartRate };
  } catch {
    return null;
  }
}

const MAX_RATE_WAITS = 12;
const MAX_ERRORS = 3;

export function proxyPageSource(hooks: ProxyHooks = {}): PageFetcher {
  const signal = hooks.signal;
  const baseSleep = hooks.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const sleep = async (ms: number) => {
    await baseSleep(ms);
    if (signal?.aborted) throw new AbortedError();
  };
  const doFetch = hooks.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  return async function fetchPage<R extends Resource>(resource: R, nextToken?: string): Promise<Page<R>> {
    const url = `/api/whoop/${resource}${nextToken ? `?nextToken=${encodeURIComponent(nextToken)}` : ""}`;
    let waits = 0;
    let errors = 0;
    for (;;) {
      if (signal?.aborted) throw new AbortedError();
      let res: Response | null = null;
      try {
        res = await doFetch(url, { cache: "no-store", credentials: "same-origin", signal });
      } catch {
        if (signal?.aborted) throw new AbortedError();
        res = null;
      }
      if (res?.ok) return (await res.json()) as Page<R>;
      if (res?.status === 401) throw new SessionExpiredError();
      if (res?.status === 429 && waits < MAX_RATE_WAITS) {
        const body = (await res.json().catch(() => ({}))) as { retryAfterSeconds?: number };
        const secs = Math.min(120, Math.max(1, Math.ceil(body.retryAfterSeconds ?? 5)));
        waits += 1;
        hooks.onWait?.(secs);
        await sleep(secs * 1000);
        hooks.onResume?.();
        continue;
      }
      errors += 1;
      if (errors >= MAX_ERRORS) throw new UnavailableError();
      await sleep(2000 * errors);
    }
  };
}
