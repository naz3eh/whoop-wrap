import { describe, expect, it } from "vitest";
import { loadFonts } from "./fonts";
import { balanceLines, fitHeadline, fitLabel, fitNumber, SAFETY, truncate } from "./fit";

const { measure } = await loadFonts();

describe("fitNumber", () => {
  it("keeps the cap when the number fits", () => {
    expect(fitNumber(measure, "18.7", "D", 928, 300, -0.02)).toBe(300);
  });
  it("shrinks an 8-digit number to the width", () => {
    const size = fitNumber(measure, "12,345,678", "D", 928, 300, -0.02);
    expect(size).toBeLessThan(300);
    expect(measure("12,345,678", "D", size, -0.02) * SAFETY).toBeLessThanOrEqual(928);
    expect(measure("12,345,678", "D", size + 2, -0.02) * SAFETY).toBeGreaterThan(928);
  });
});

describe("fitHeadline", () => {
  it("uses 72 px for a short headline", () => {
    expect(fitHeadline(measure, "green on 175 of 339 days", [72, 68, 64, 60, 56], 928, 3)).toEqual({ size: 72, lines: ["green on 175 of 339 days"] });
  });
  it("needs 56 px for a long 3-line headline", () => {
    const text = "a much longer headline that keeps going well past what fits so it has to drop all the way down to";
    const r = fitHeadline(measure, text, [72, 68, 64, 60, 56], 928, 3);
    expect(r.size).toBe(56);
    expect(r.lines).toHaveLength(3);
    expect(r.lines.join(" ")).toBe(text);
  });
  it("truncates when even 56 px is not enough", () => {
    const text = Array.from({ length: 40 }, (_, i) => `word${i}`).join(" ");
    const r = fitHeadline(measure, text, [72, 68, 64, 60, 56], 928, 3);
    expect(r.size).toBe(56);
    expect(r.lines).toHaveLength(3);
    expect(r.lines[2].endsWith("…")).toBe(true);
  });
  it("fits a headline with a long first name", () => {
    const r = fitHeadline(measure, "that's a wrap on 2026, bartholomew-alexande", [72, 68, 64, 60, 56], 928, 3);
    expect(r.lines.length).toBeLessThanOrEqual(3);
    for (const l of r.lines) expect(measure(l, "M", r.size, -0.025) * SAFETY).toBeLessThanOrEqual(928);
  });
});

describe("balanceLines", () => {
  it("leaves no orphan word on the last line", () => {
    const lw = (s: string) => s.length * 10;
    const lines = balanceLines("one two three four five six seven".split(" "), 300, lw);
    expect(lines).toHaveLength(2);
    expect(lines[1].split(" ").length).toBeGreaterThan(1);
    for (const l of lines) expect(lw(l)).toBeLessThanOrEqual(300);
  });
});

describe("truncate and fitLabel", () => {
  it("truncates a label that cannot fit", () => {
    const t = truncate(measure, "a very long label that cannot possibly fit", "M", 36, 300);
    expect(t.endsWith("…")).toBe(true);
    expect(measure(t, "M", 36) * SAFETY).toBeLessThanOrEqual(300);
  });
  it("shrinks before truncating", () => {
    const r = fitLabel(measure, "Strain on your hardest day", "X", 38, 420, 28);
    expect(r.size).toBeLessThan(38);
    expect(r.size).toBeGreaterThanOrEqual(28);
  });
  it("leaves short text alone", () => {
    expect(truncate(measure, "Jan", "M", 36, 300)).toBe("Jan");
  });
});
