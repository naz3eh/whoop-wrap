import type { Page, RecordOf, Resource } from "./schemas";

export type PageFetcher = <R extends Resource>(resource: R, nextToken?: string) => Promise<Page<R>>;

export interface PageProgress {
  resource: Resource;
  pages: number;
  records: number;
}

export const MAX_PAGES = 400;

/**
 * Loops pages until `next_token` is missing or empty. Used by the browser (against the proxy),
 * by demo mode (against the synthetic page source) and by the tests (against a mock).
 */
export async function paginate<R extends Resource>(
  resource: R,
  fetchPage: PageFetcher,
  onPage?: (p: PageProgress, page: Page<R>) => void,
): Promise<RecordOf<R>[]> {
  const out: RecordOf<R>[] = [];
  let token: string | undefined;
  let pages = 0;
  do {
    const page = await fetchPage(resource, token);
    out.push(...page.records);
    pages += 1;
    onPage?.({ resource, pages, records: out.length }, page);
    token = page.next_token ? page.next_token : undefined;
    if (pages >= MAX_PAGES) break;
  } while (token);
  return out;
}
