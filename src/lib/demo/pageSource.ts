import type { PageFetcher } from "@/lib/whoop/paginate";
import type { Page, RawWhoopYear, RecordOf, Resource } from "@/lib/whoop/schemas";

export const DEMO_PAGE_SIZE = 25;

/**
 * Serves a synthetic year 25 records at a time with an opaque `next_token`, the same way the
 * WHOOP collections do, so demo mode runs the real pagination loop.
 */
export function demoPageSource(raw: RawWhoopYear, opts: { pageSize?: number; delayMs?: number } = {}): PageFetcher {
  const size = opts.pageSize ?? DEMO_PAGE_SIZE;
  return async <R extends Resource>(resource: R, nextToken?: string): Promise<Page<R>> => {
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
    const all = raw[resource] as RecordOf<R>[];
    const offset = nextToken ? Number(atob(nextToken).split(":")[1]) : 0;
    const records = all.slice(offset, offset + size);
    const next = offset + size < all.length ? btoa(`${resource}:${offset + size}`) : undefined;
    return { records, ...(next ? { next_token: next } : {}) };
  };
}
