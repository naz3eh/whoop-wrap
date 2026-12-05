import { describe, expect, it } from "vitest";
import { demoPageSource } from "@/lib/demo/pageSource";
import { DEMO_AS_OF, generateSyntheticYear } from "@/lib/demo/generate";
import { cycle } from "@/test/fixtures";
import { paginate, type PageFetcher } from "./paginate";
import type { Cycle } from "./schemas";

describe("paginate", () => {
  it("follows next_token until it is empty", async () => {
    const all: Cycle[] = Array.from({ length: 60 }, (_, i) => cycle({ id: i, start: "2026-01-01T00:00:00.000Z", end: "2026-01-02T00:00:00.000Z" }));
    const calls: (string | undefined)[] = [];
    const fetcher = (async (_r: string, token?: string) => {
      calls.push(token);
      const offset = token ? Number(token) : 0;
      const records = all.slice(offset, offset + 25);
      // The last page sends an empty string, which also means "no more pages".
      return { records, next_token: offset + 25 < all.length ? String(offset + 25) : "" };
    }) as PageFetcher;
    const progress: number[] = [];
    const out = await paginate("cycle", fetcher, (p) => progress.push(p.records));
    expect(out).toHaveLength(60);
    expect(calls).toEqual([undefined, "25", "50"]);
    expect(progress).toEqual([25, 50, 60]);
  });

  it("stops when next_token is missing", async () => {
    const fetcher = (async () => ({ records: [] })) as PageFetcher;
    expect(await paginate("sleep", fetcher)).toEqual([]);
  });

  it("pages the synthetic year 25 records at a time", async () => {
    const raw = generateSyntheticYear({ persona: "steady", asOf: DEMO_AS_OF });
    let pages = 0;
    const out = await paginate("workout", demoPageSource(raw), () => (pages += 1));
    expect(out).toEqual(raw.workout);
    expect(pages).toBe(Math.ceil(raw.workout.length / 25));
  });
});
