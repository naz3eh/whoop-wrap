import { computeWrap, wrapWindow, type BodyMeasurement, type WrapStats } from "@/lib/stats";
import { paginate, type PageFetcher, type PageProgress } from "@/lib/whoop/paginate";
import { RESOURCES, type RawWhoopYear, type Resource } from "@/lib/whoop/schemas";

export type ProgressMap = Record<Resource, PageProgress>;

export function emptyProgress(): ProgressMap {
  return Object.fromEntries(RESOURCES.map((r) => [r, { resource: r, pages: 0, records: 0 }])) as ProgressMap;
}

/**
 * Fetches the four collections in parallel (each one page at a time by next_token), computes the
 * wrap, and returns only the derived stats. The raw records go out of scope when this returns.
 */
export async function buildWrap(opts: {
  fetchPage: PageFetcher;
  firstName: string | null;
  asOf: string;
  onProgress?: (p: PageProgress) => void;
  /** Reads the single body-measurement record. Any failure counts as no record. */
  fetchBody?: () => Promise<BodyMeasurement | null>;
  /** Called once the body request settles, with whether WHOOP had a record. */
  onBody?: (found: boolean) => void;
}): Promise<WrapStats> {
  const { year } = wrapWindow(opts.asOf);
  const bodyRequest = (opts.fetchBody ? opts.fetchBody().catch(() => null) : Promise.resolve(null)).then((b) => {
    opts.onBody?.(b !== null);
    return b;
  });
  const [cycle, recovery, sleep, workout] = await Promise.all(
    RESOURCES.map((r) => paginate(r, opts.fetchPage, (p) => opts.onProgress?.(p))),
  );
  const body = await bodyRequest;
  const raw = { firstName: opts.firstName, cycle, recovery, sleep, workout } as RawWhoopYear;
  return computeWrap(raw, { asOf: opts.asOf, year, body });
}
