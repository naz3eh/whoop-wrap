import { describe, expect, it } from "vitest";
import { topForBaseline } from "./metrics";

describe("topForBaseline", () => {
  it("matches the formula for Inter", () => {
    // asc 1984/2048, desc 494/2048, size 32, line height 40.
    const asc = 1984 / 2048;
    const desc = 494 / 2048;
    const expected = 1294 - ((40 - (asc + desc) * 32) / 2 + asc * 32);
    expect(topForBaseline(1294, "M", 32, 40)).toBeCloseTo(expected, 10);
  });
  it("matches the formula for Bricolage", () => {
    // asc 0.93, desc 0.27: (L - 1.2 S) / 2 + 0.93 S.
    expect(topForBaseline(500, "D", 300, 300)).toBeCloseTo(500 - ((300 - 360) / 2 + 279), 10);
  });
  it("puts the baseline at asc * S when the line box equals the font box", () => {
    const S = 100;
    const L = ((1984 + 494) / 2048) * S;
    expect(topForBaseline(1000, "B", S, L)).toBeCloseTo(1000 - (1984 / 2048) * S, 10);
  });
});
