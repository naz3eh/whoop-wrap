import { describe, expect, it } from "vitest";
import { COMPARISONS } from "./comparisons";

describe("comparison constants", () => {
  it.each(COMPARISONS)("$id has an https source and an access date", (c) => {
    expect(c.sourceUrl).toMatch(/^https:\/\//);
    expect(c.accessed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(c.value).toBeGreaterThan(0);
  });
  it("has unique ids", () => {
    expect(new Set(COMPARISONS.map((c) => c.id)).size).toBe(COMPARISONS.length);
  });
});
