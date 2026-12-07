import { describe, expect, it } from "vitest";
import { BANNED_HEALTH, BANNED_LIFTING, BANNED_NOVELTY, BANNED_VRAJ, containsPhrase } from "@/lib/copy/banned";
import { summaryCopy } from "@/lib/copy/deck";
import { DEMO_PERSONAS } from "@/lib/demo/generate";
import { demoStats } from "@/lib/demo/stats";
import { captionDraft, cardFileName, deckIds, wideIds, xIntentUrl, zipFileName } from "./cards-client";

describe("caption draft", () => {
  for (const p of DEMO_PERSONAS) {
    it(`uses real numbers and clean copy for ${p}`, () => {
      const stats = demoStats(p);
      const c = captionDraft(stats);
      expect(c).toMatch(/^my \d{4}, wrapped: /);
      expect(c).not.toMatch(/[–—]|NaN|undefined|null/);
      const lower = c.toLowerCase();
      for (const w of [...BANNED_HEALTH, ...BANNED_NOVELTY]) expect(lower).not.toContain(w.toLowerCase());
      for (const w of [...BANNED_LIFTING, ...BANNED_VRAJ]) expect(containsPhrase(c, w), w).toBe(false);
      // The retired persona captions ("the metronome" and the rest) are gone.
      expect(lower).not.toMatch(/metronome|night owl|weekend warrior|comeback kid|recovery machine|fresh start/);
      // The numbers are the summary card's.
      expect(c).toContain(summaryCopy(stats).head);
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
  it("numbers story cards by their place in the deck and X cards by their place among the wide cards", () => {
    const s = demoStats("sparse");
    const deck = deckIds(s);
    expect(cardFileName(s, deck[0], "story")).toBe(`year-wrap-${s.meta.year}-01-${deck[0]}.png`);
    expect(cardFileName(s, "summary", "story")).toBe(`year-wrap-${s.meta.year}-${String(deck.length).padStart(2, "0")}-summary.png`);
    const wide = wideIds(s);
    expect(wide).not.toContain("distance");
    expect(cardFileName(s, wide[1], "x")).toBe(`year-wrap-${s.meta.year}-x-02-${wide[1]}.png`);
    expect(zipFileName(s)).toBe(`year-wrap-${s.meta.year}.zip`);
  });

  it("lists the deck the viewer shows: 17 cards for steady, 12 for sparse", () => {
    expect(deckIds(demoStats("steady"))).toHaveLength(17);
    expect(deckIds(demoStats("sparse"))).toHaveLength(12);
    expect(wideIds(demoStats("steady"))).toEqual(["favourite", "hardest", "distance", "recovery", "sleep", "summary"]);
  });
});
