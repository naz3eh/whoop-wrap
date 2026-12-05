import { describe, expect, it } from "vitest";
import { BANNED_HEALTH, BANNED_NOVELTY } from "@/lib/copy/banned";
import { DEMO_PERSONAS } from "@/lib/demo/generate";
import { demoStats } from "@/lib/demo/stats";
import { captionDraft, cardFileName, xIntentUrl, zipFileName } from "./cards-client";

describe("caption draft", () => {
  for (const p of DEMO_PERSONAS) {
    it(`uses real numbers and clean copy for ${p}`, () => {
      const stats = demoStats(p);
      const c = captionDraft(stats);
      expect(c).toMatch(/^my \d{4}, wrapped: /);
      expect(c).not.toMatch(/[–—]|NaN|undefined|null/);
      const lower = c.toLowerCase();
      for (const w of [...BANNED_HEALTH, ...BANNED_NOVELTY]) expect(lower).not.toContain(w.toLowerCase());
      expect(c.length).toBeLessThanOrEqual(240);
    });
  }
});

describe("x intent", () => {
  it("uses the documented tweet intent and encodes the text", () => {
    expect(xIntentUrl("a b & c")).toBe("https://x.com/intent/tweet?text=a%20b%20%26%20c");
  });
});

describe("file names", () => {
  it("numbers story and X cards by their position in each set", () => {
    const s = demoStats("steady");
    expect(cardFileName(s, "sleep", "story")).toBe(`year-wrap-${s.meta.year}-01-sleep.png`);
    expect(cardFileName(s, "closing", "story")).toBe(`year-wrap-${s.meta.year}-11-closing.png`);
    expect(cardFileName(s, "strain", "x")).toBe(`year-wrap-${s.meta.year}-x-02-strain.png`);
    expect(zipFileName(s)).toBe(`year-wrap-${s.meta.year}.zip`);
  });
});
