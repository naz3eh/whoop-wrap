import { describe, expect, it } from "vitest";
import { clock, fmt1, fmtCompact, fmtInt, fmtRatio, fmtSignedPct } from "./format";

describe("format", () => {
  it("groups thousands", () => {
    expect(fmtInt(12345678)).toBe("12,345,678");
    expect(fmtInt(999)).toBe("999");
    expect(fmt1(2624.14)).toBe("2,624.1");
    expect(fmt1(7)).toBe("7.0");
  });
  it("compacts", () => {
    expect(fmtCompact(2_470_000)).toBe("2.47M");
    expect(fmtCompact(327_400)).toBe("327k");
    expect(fmtCompact(4_200)).toBe("4.2k");
    expect(fmtCompact(950)).toBe("950");
  });
  it("formats ratios, signed percents and clocks", () => {
    expect(fmtRatio(12.4)).toBe("12\u00d7");
    expect(fmtRatio(4.71)).toBe("4.7\u00d7");
    expect(fmtRatio(0.527)).toBe("0.53\u00d7");
    expect(fmtSignedPct(11.2)).toBe("+11%");
    expect(fmtSignedPct(-6)).toBe("-6%");
    expect(fmtSignedPct(0.2)).toBe("0%");
    expect(clock(45)).toBe("00:45");
    expect(clock(1420.5)).toBe("23:41");
  });
});
